import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compare, findCitations, notInThisRepo } from './citations.js';
import { lastChanged } from './modified.js';
import { loadProject } from './project.js';
import { scenarioIds, slug } from './scenarios.js';
import { listStandards } from './standards.js';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** True if the spec header still has the retired "Standards:" line. */
const hasStandardsLine = (text) => {
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) return false;
    if (/^Standards:/i.test(line)) return true;
  }
  return false;
};

/**
 * Validates one spec.md. Returns an array of { level, message }.
 *
 * Format:
 *   # <Title>
 *   ## Purpose
 *   ### Requirement: <name>      (text, SHALL/MUST)
 *   #### Scenario: <name>        (WHEN ... THEN ...)
 */
export function validateSpec(text) {
  const issues = [];
  const err = (message) => issues.push({ level: 'error', message });
  const warn = (message) => issues.push({ level: 'warning', message });

  const lines = text.split(/\r?\n/);
  if (!lines.some((l) => /^# \S/.test(l))) err('missing a "# Title" heading');
  if (/\bTODO\b/.test(text)) warn('spec still contains TODO placeholders');
  if (hasStandardsLine(text)) {
    warn('the "Standards:" line is no longer used: standards are chosen when generating the plan');
  }
  if (!lines.some((l) => /^## Purpose\s*$/.test(l))) err('missing a "## Purpose" section');

  const requirements = [];
  let req = null;
  let scenario = null;

  for (const line of lines) {
    let m;
    if ((m = /^### Requirement:\s*(.*)$/.exec(line))) {
      req = { name: m[1].trim(), body: [], scenarios: [] };
      requirements.push(req);
      scenario = null;
    } else if ((m = /^#### Scenario:\s*(.*)$/.exec(line))) {
      if (!req) {
        err(`scenario "${m[1].trim()}" appears before any requirement`);
        continue;
      }
      scenario = { name: m[1].trim(), lines: [] };
      req.scenarios.push(scenario);
    } else if (/^#{1,6}\s*(Requirement|Scenario)\b/i.test(line)) {
      err(`malformed heading "${line.trim()}" (use "### Requirement: <name>" / "#### Scenario: <name>")`);
    } else if (/^##\s/.test(line) || /^#\s/.test(line)) {
      req = null;
      scenario = null;
    } else if (scenario) {
      scenario.lines.push(line);
    } else if (req) {
      req.body.push(line);
    }
  }

  if (requirements.length === 0) err('no requirements found');

  const seen = new Set();
  for (const r of requirements) {
    if (!r.name) err('requirement with an empty name');
    if (seen.has(slug(r.name))) err(`duplicate requirement "${r.name}" (ids must be unique)`);
    seen.add(slug(r.name));

    if (!/\b(SHALL|MUST)\b/.test(r.body.join(' '))) {
      err(`requirement "${r.name}" has no SHALL/MUST statement`);
    }
    if (r.scenarios.length === 0) err(`requirement "${r.name}" has no scenarios`);

    const scenarioSlugs = new Set();
    for (const s of r.scenarios) {
      if (scenarioSlugs.has(slug(s.name))) {
        err(`duplicate scenario "${s.name}" in requirement "${r.name}" (ids must be unique)`);
      }
      scenarioSlugs.add(slug(s.name));
      const body = s.lines.join('\n');
      if (!/\bWHEN\b|\bGIVEN\b/.test(body)) warn(`scenario "${s.name}" (in "${r.name}") has no WHEN/GIVEN step`);
      if (!/\bTHEN\b/.test(body)) err(`scenario "${s.name}" (in "${r.name}") has no THEN step`);
    }
  }
  return issues;
}

/** One result per scenario: ok (with the tests that cite it) or n/a (not in this repo, per plan.md). Missing ones are reported as errors. */
function scenarioResults(scenarios, citations, { notHere }) {
  const results = [];
  for (const s of scenarios) {
    const files = citations.get(s.id);
    if (files) results.push({ id: s.id, status: 'ok', files });
    else if (notHere.some((n) => n.id === s.id)) results.push({ id: s.id, status: 'n/a', files: [] });
  }
  return results;
}

const scenarioLine = ({ id, status, files }) =>
  status === 'ok' ? `  ok     ${id}  (${files.join(', ')})` : `  n/a    ${id}  (not in this repo, per plan.md)`;

/**
 * Checks the project at <rootArg>. Prints a report (JSON with { json: true }).
 * Returns a process exit code (1 if any error).
 */
export function check(rootArg = '.', { json = false } = {}) {
  const fatal = (message) => {
    if (json) console.log(JSON.stringify({ error: message }, null, 2));
    else console.error(message);
    return 1;
  };
  const project = loadProject(rootArg);
  if (project.error) return fatal(project.error);
  const { root, base, specsDir, plansDir, standardsDir, isSpecsRepo, usesSpecsRepo } = project;

  if (!existsSync(base)) return fatal(`No specline/ folder in ${root}. Run "specline init" first.`);

  let errors = 0;
  let warnings = 0;
  const issues = [];
  const scenarios = [];
  const lines = []; // the text report, in order
  const report = (level, where, message) => {
    issues.push({ level, where, message });
    lines.push(`  ${level === 'error' ? 'ERROR' : 'warn '}  ${where}: ${message}`);
    if (level === 'error') errors++;
    else warnings++;
  };

  // A specs-only repo has no standards or plans.
  if (!isSpecsRepo) {
    if (!existsSync(standardsDir)) report('error', 'specline/standards', 'folder is missing');
    else if (listStandards(standardsDir).length === 0) report('warning', 'specline/standards', 'no .md files');
  }

  let capabilities = 0;
  const weak = new Set(); // ids cited only by tests with no assertion nearby
  let citations = null; // scanned once, and only if some capability has a plan
  if (!existsSync(specsDir)) {
    // A new repo has no specs folder until the first spec is written; a wrong "specs" path is a mistake.
    if (usesSpecsRepo) report('error', 'specs', `specs folder not found: ${specsDir} (check "specs" in specline/config.json)`);
    else report('warning', 'specs', 'no specs yet (ask your agent to write the first spec)');
  } else {
    for (const name of readdirSync(specsDir).sort()) {
      const dir = join(specsDir, name);
      if (!statSync(dir).isDirectory()) continue;
      capabilities++;
      const where = `specline/specs/${name}`;

      if (!KEBAB.test(name)) report('error', where, 'capability folder must be kebab-case');

      const specFile = join(dir, 'spec.md');
      let spec = null; // the text of a spec with no errors
      if (!existsSync(specFile)) {
        report('error', where, 'spec.md is missing');
      } else {
        const text = readFileSync(specFile, 'utf8');
        const issues = validateSpec(text);
        for (const issue of issues) report(issue.level, `${where}/spec.md`, issue.message);
        if (!issues.some((i) => i.level === 'error')) spec = text;
      }

      if (!isSpecsRepo) {
        const planFile = join(plansDir, name, 'plan.md');
        if (!existsSync(planFile)) {
          report('warning', where, 'no plan.md yet (have your agent write the plan before implementing)');
        } else if (spec) {
          if (lastChanged(specFile) > lastChanged(planFile)) {
            report('warning', where, 'spec.md changed after plan.md was written: the plan may be stale (ask your agent for a new plan)');
          }
          // A written plan means this repo implements the capability: every scenario needs a test.
          citations ??= findCitations(root, weak);
          const ids = scenarioIds(spec, name);
          const result = compare(ids, citations, name, notInThisRepo(readFileSync(planFile, 'utf8')));
          for (const r of scenarioResults(ids, citations, result)) {
            scenarios.push(r);
            lines.push(scenarioLine(r));
          }
          for (const s of result.missing) {
            scenarios.push({ id: s.id, status: 'missing', files: [] });
            report('error', where, `scenario "${s.scenario}" has no test (cite: specline: ${s.id})`);
          }
          for (const s of result.covered) {
            if (weak.has(s.id)) report('warning', where, `${s.id} is cited in ${citations.get(s.id).join(', ')} but no assertion was found near the citation (does the test check the outcome?)`);
          }
          for (const id of result.orphans) report('error', where, `${id} is cited in ${citations.get(id).join(', ')} but is not in the spec`);
        }
      }
    }
    if (capabilities === 0) report('warning', 'specs', 'no capabilities yet');
  }

  const summary = `Checked ${capabilities} capabilit${capabilities === 1 ? 'y' : 'ies'}: ${errors} error(s), ${warnings} warning(s).`;
  if (json) {
    console.log(JSON.stringify({ capabilities, errors, warnings, issues, scenarios }, null, 2));
  } else {
    for (const line of lines) console.log(line);
    console.log(`\n${summary}`);
    if (citations) console.log('specline does not run tests. Run your test suite to confirm they pass.');
  }
  return errors > 0 ? 1 : 0;
}
