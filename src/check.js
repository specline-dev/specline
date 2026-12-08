import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { slug } from './scenarios.js';
import { isValidStandardName, listStandards } from './standards.js';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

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
    if (seen.has(r.name)) err(`duplicate requirement "${r.name}"`);
    seen.add(r.name);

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

/**
 * Reads the optional "Standards: a, b" line from the header of a spec (before the
 * first "## " heading). Returns an array of standard names, or null if not declared.
 */
export function parseStandards(text) {
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) break;
    const m = /^Standards:\s*(.*)$/i.exec(line);
    if (m) {
      return m[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return null;
}

/** Checks <root>/specline. Returns a process exit code (1 if any error). */
export function check(rootArg = '.') {
  const root = resolve(rootArg);
  const base = join(root, 'specline');
  let errors = 0;
  let warnings = 0;

  const report = (level, where, message) => {
    console.log(`  ${level === 'error' ? 'ERROR' : 'warn '}  ${where}: ${message}`);
    if (level === 'error') errors++;
    else warnings++;
  };

  if (!existsSync(base)) {
    console.error(`No specline/ folder in ${root}. Run "specline init" first.`);
    return 1;
  }

  const standards = join(base, 'standards');
  if (!existsSync(standards)) report('error', 'specline/standards', 'folder is missing');
  else if (listStandards(standards).length === 0) {
    report('warning', 'specline/standards', 'no .md files');
  }
  const knownStandards = new Set(listStandards(standards).map((s) => s.name));

  const specs = join(base, 'specs');
  let capabilities = 0;
  if (!existsSync(specs)) {
    report('error', 'specline/specs', 'folder is missing');
  } else {
    for (const name of readdirSync(specs).sort()) {
      const dir = join(specs, name);
      if (!statSync(dir).isDirectory()) continue;
      capabilities++;
      const where = `specline/specs/${name}`;

      if (!KEBAB.test(name)) report('error', where, 'capability folder must be kebab-case');

      const specFile = join(dir, 'spec.md');
      if (!existsSync(specFile)) {
        report('error', where, 'spec.md is missing');
      } else {
        const text = readFileSync(specFile, 'utf8');
        for (const issue of validateSpec(text)) {
          report(issue.level, `${where}/spec.md`, issue.message);
        }
        const declared = parseStandards(text);
        if (declared?.length === 0) report('error', `${where}/spec.md`, 'empty "Standards:" line');
        for (const name of declared ?? []) {
          if (!isValidStandardName(name)) {
            report('error', `${where}/spec.md`, `invalid standard name "${name}" (use e.g. backend/coding)`);
          } else if (!knownStandards.has(name)) {
            report('error', `${where}/spec.md`, `unknown standard "${name}" (no specline/standards/${name}.md)`);
          }
        }
      }

      if (!existsSync(join(dir, 'plan.md'))) {
        report('warning', where, 'plan.md is missing (generate it before implementing)');
      }
    }
    if (capabilities === 0) report('warning', 'specline/specs', 'no capabilities yet');
  }

  console.log(
    `\nChecked ${capabilities} capabilit${capabilities === 1 ? 'y' : 'ies'}: ${errors} error(s), ${warnings} warning(s).`,
  );
  return errors > 0 ? 1 : 0;
}
