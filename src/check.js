import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isPromptStub, loadProject } from './project.js';
import { slug } from './scenarios.js';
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
  if (!existsSync(specsDir)) {
    report(
      'error',
      'specs',
      usesSpecsRepo
        ? `specs folder not found: ${specsDir} (check "specs" in specline/config.json)`
        : 'specline/specs: folder is missing',
    );
  } else {
    for (const name of readdirSync(specsDir).sort()) {
      const dir = join(specsDir, name);
      if (!statSync(dir).isDirectory()) continue;
      capabilities++;
      const where = `specline/specs/${name}`;

      if (!KEBAB.test(name)) report('error', where, 'capability folder must be kebab-case');

      const specFile = join(dir, 'spec.md');
      if (!existsSync(specFile)) {
        report('error', where, 'spec.md is missing');
      } else {
        for (const issue of validateSpec(readFileSync(specFile, 'utf8'))) {
          report(issue.level, `${where}/spec.md`, issue.message);
        }
      }

      if (!isSpecsRepo) {
        const planFile = join(plansDir, name, 'plan.md');
        if (!existsSync(planFile)) {
          report('warning', where, 'plan.md is missing (generate it before implementing)');
        } else if (isPromptStub(readFileSync(planFile, 'utf8'))) {
          report('warning', where, 'plan.md still holds the planning prompt (have your agent write the plan)');
        }
      }
    }
    if (capabilities === 0) report('warning', 'specs', 'no capabilities yet');
  }

  console.log(
    `\nChecked ${capabilities} capabilit${capabilities === 1 ? 'y' : 'ies'}: ${errors} error(s), ${warnings} warning(s).`,
  );
  return errors > 0 ? 1 : 0;
}
