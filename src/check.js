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

/** One line per scenario: cited (with source files containing the reference) or n/a. Missing citations are errors. */
function scenarioLines(scenarios, citations, { notHere }) {
  const lines = [];
  for (const s of scenarios) {
    const files = citations.get(s.id);
    if (files) lines.push(`  cited  ${s.id}  (${files.join(', ')})`);
    else if (notHere.some((n) => n.id === s.id)) lines.push(`  n/a    ${s.id}  (not in this repo, per plan.md)`);
  }
  return lines;
}

/** Checks the project at <rootArg>. Returns a process exit code (1 if any error). */
export function check(rootArg = '.') {
  const project = loadProject(rootArg);
  if (project.error) {
    console.error(project.error);
    return 1;
  }
  const { root, base, specsDir, plansDir, standardsDir, isSpecsRepo, usesSpecsRepo } = project;

  if (!existsSync(base)) {
    console.error(`No specline/ folder in ${root}. Run "specline init" first.`);
    return 1;
  }

  let errors = 0;
  let warnings = 0;
  const report = (level, where, message) => {
    console.log(`  ${level === 'error' ? 'ERROR' : 'warn '}  ${where}: ${message}`);
    if (level === 'error') errors++;
    else warnings++;
  };

  // A specs-only repo has no standards or plans.
  if (!isSpecsRepo) {
    if (!existsSync(standardsDir)) report('error', 'specline/standards', 'folder is missing');
    else if (listStandards(standardsDir).length === 0) report('warning', 'specline/standards', 'no .md files');
  }

  let capabilities = 0;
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
          // A written plan means this repo implements the capability: every applicable scenario needs a source citation.
          citations ??= findCitations(root);
          const scenarios = scenarioIds(spec, name);
          const result = compare(scenarios, citations, name, notInThisRepo(readFileSync(planFile, 'utf8')));
          for (const line of scenarioLines(scenarios, citations, result)) console.log(line);
          for (const s of result.missing) report('error', where, `scenario "${s.scenario}" has no source citation (expected in a test: spec: ${s.id})`);
          for (const id of result.orphans) report('error', where, `${id} is cited in ${citations.get(id).join(', ')} but is not in the spec`);
        }
      }
    }
    if (capabilities === 0) report('warning', 'specs', 'no capabilities yet');
  }

  console.log(
    `\nChecked ${capabilities} capabilit${capabilities === 1 ? 'y' : 'ies'}: ${errors} error(s), ${warnings} warning(s).`,
  );
  if (citations) console.log('specline does not run tests; it checks source citations only and does not evaluate whether they are meaningful. Run your test suite to confirm it passes.');
  return errors > 0 ? 1 : 0;
}
