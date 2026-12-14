import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compare, findAllCitations } from './citations.js';
import { lastChanged } from './modified.js';
import { loadProject } from './project.js';
import { scenarioIds, slug } from './scenarios.js';
import { readResults } from './results.js';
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

const RESULT_LABEL = { passed: 'passing', failed: 'FAILING', skipped: 'skipped' };

/** One line per cited scenario, with the source files containing the reference. */
function scenarioLines(scenarios, citations, results, testedIn, repoLabels) {
  const lines = [];
  for (const s of scenarios) {
    const files = citations.get(s.id);
    if (files) {
      const repos = testedIn.get(s.id);
      const testedInText = repos?.length
        ? `  must be tested in: ${repos.map((repo) => repoLabels.get(repo) ?? repo).join(', ')}`
        : '';
      lines.push(`  cited  ${s.id}  (${files.join(', ')})${results ? `  ${RESULT_LABEL[results.get(s.id)] ?? 'no result'}` : ''}${testedInText}`);
    }
  }
  return lines;
}

/** Checks the project at <rootArg>. Returns a process exit code (1 if any error). */
export function check(rootArg = '.', { results: resultsPath } = {}) {
  let results = null; // Map<scenario id, passed|failed|skipped> from --results
  if (resultsPath) {
    const read = readResults(resultsPath);
    if (read.error) {
      console.error(read.error);
      return 1;
    }
    results = read.results;
  }
  const project = loadProject(rootArg);
  if (project.error) {
    console.error(project.error);
    return 1;
  }
  const {
    root,
    base,
    specsDir,
    plansDir,
    standardsDir,
    isSpecsRepo,
    usesSpecsRepo,
    scanRoots,
    testedIn,
    repoLabels,
    testedInLocation,
  } = project;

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

  // Coverage is checked wherever there is code to look at: a code repo, or a specs repo that lists its code repos.
  const checksCoverage = scanRoots.length > 0;
  const missingRepos = scanRoots.filter((r) => !existsSync(r));
  for (const r of missingRepos) report('warning', 'specline/config.json', `repo not found: ${r}; its tests were not scanned, so coverage is partial`);
  const coverageLevel = missingRepos.length > 0 ? 'warning' : 'error'; // with a repo missing, uncited scenarios may be covered there

  let capabilities = 0;
  const asserted = new Set(); // scenario ids cited with an assertion nearby
  let citations = null; // scanned once, and only if some capability has a valid spec
  let citationsByRepo = null;
  const knownScenarioIds = new Set();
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
        for (const scenario of scenarioIds(text, name)) knownScenarioIds.add(scenario.id);
        const issues = validateSpec(text);
        for (const issue of issues) report(issue.level, `${where}/spec.md`, issue.message);
        if (!issues.some((i) => i.level === 'error')) spec = text;
      }

      // Plans are disposable: they only get a stale warning, and never decide what is checked.
      if (!isSpecsRepo && spec) {
        const planFile = join(plansDir, name, 'plan.md');
        if (existsSync(planFile) && lastChanged(specFile) > lastChanged(planFile)) {
          report('warning', where, 'spec.md changed after plan.md was written: the plan may be stale (ask your agent for a new plan)');
        }
      }
      if (checksCoverage && spec) {
        // Every scenario needs a source citation in one of the repos.
        citationsByRepo ??= new Map();
        citations ??= findAllCitations(scanRoots, asserted, citationsByRepo);
        const scenarios = scenarioIds(spec, name);
        const result = compare(scenarios, citations, name);
        for (const line of scenarioLines(scenarios, citations, results, testedIn, repoLabels)) console.log(line);
        const passing = result.covered.filter((s) => results?.get(s.id) === 'passed').length;
        console.log(`  reference completeness: ${result.covered.length} of ${scenarios.length} scenarios cited${results ? `, ${passing} passing in the results` : ''} (${name})`);
        for (const s of scenarios) {
          for (const repo of testedIn.get(s.id) ?? []) {
            const label = repoLabels.get(repo) ?? repo;
            if (!existsSync(repo)) {
              report('warning', where, `scenario "${s.scenario}" must be tested in "${label}", which is not on disk; coverage is partial`);
            } else if (!citationsByRepo.get(repo)?.has(s.id)) {
              report('error', where, `scenario "${s.scenario}" is not tested in "${label}": cite it in a test there (spec: ${s.id})`);
            }
          }
        }
        for (const s of result.covered) {
          if (!asserted.has(s.id)) report('warning', where, `scenario "${s.scenario}" is cited in ${citations.get(s.id).join(', ')} but no assertion follows the citation: check that the test asserts the THEN (spec: ${s.id})`);
          if (!results) continue;
          const status = results.get(s.id);
          if (status === 'failed') report('error', where, `scenario "${s.scenario}" has a failing test in the results (spec: ${s.id}); fix the code or the test`);
          else if (status === 'skipped') report('warning', where, `scenario "${s.scenario}" has only skipped tests in the results (spec: ${s.id})`);
          else if (!status) report('warning', where, `scenario "${s.scenario}" is cited but no test in the results names it; put "spec: ${s.id}" in the test's display name so its result can be found`);
        }
        for (const s of result.missing) {
          if (testedIn.has(s.id)) continue; // the per-repo report above is more useful
          report(coverageLevel, where, `scenario "${s.scenario}" has no source citation (expected in a test: spec: ${s.id})`);
        }
        for (const id of result.orphans) report('error', where, `${id} is cited in ${citations.get(id).join(', ')} but is not in the spec`);
      }
    }
    if (capabilities === 0) report('warning', 'specs', 'no capabilities yet');
  }

  for (const id of testedIn.keys()) {
    if (!knownScenarioIds.has(id)) {
      report('error', testedInLocation, `testedIn refers to a scenario that is not in the specs: ${id}`);
    }
  }

  console.log(
    `\nChecked ${capabilities} capabilit${capabilities === 1 ? 'y' : 'ies'}: ${errors} error(s), ${warnings} warning(s).`,
  );
  if (citations && results) console.log('Test results were read from the report you gave; specline did not run the tests. Use specline-verify to judge whether each test is meaningful.');
  else if (citations) console.log('Reference completeness only, not verification: specline does not run tests or check that a citation sits in a meaningful test. Run your test suite, and ask your agent to run specline-verify to confirm the spec is implemented.');
  return errors > 0 ? 1 : 0;
}
