import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Lists every .md file under <standardsDir>, recursively, as { name, text }. */
export function listStandards(standardsDir) {
  if (!existsSync(standardsDir)) return [];
  const found = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir).sort()) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full, `${prefix}${entry}/`);
      else if (entry.endsWith('.md')) {
        found.push({ name: `${prefix}${entry.slice(0, -3)}`, text: readFileSync(full, 'utf8') });
      }
    }
  };
  walk(standardsDir, '');
  return found;
}

/** Sides (any folder under standards/, e.g. backend, frontend, mobile) that have a standards file. */
export function sidesPresent(available) {
  return [...new Set(available.filter((s) => s.name.includes('/')).map((s) => s.name.split('/')[0]))];
}

/**
 * Chooses the standards for one plan. By default: every file of the given side (all sides
 * if none) plus flat files (shared, security, ...). `only` narrows it to named standards, where a
 * bare name such as "database" resolves to "<side>/database" first, then to a flat file.
 * Returns { standards, unknown }.
 */
export function selectStandards(available, side, only) {
  if (!only) {
    return {
      standards: available.filter((s) => !side || !s.name.includes('/') || s.name.startsWith(`${side}/`)),
      unknown: [],
    };
  }
  const standards = [];
  const unknown = [];
  for (const name of only) {
    const hit =
      (side && available.find((s) => s.name === `${side}/${name}`)) || available.find((s) => s.name === name);
    if (hit) standards.push(hit);
    else unknown.push(name);
  }
  return { standards, unknown };
}

/**
 * Picks the side and standards for one command run, from the options, the repo's
 * config and what exists on disk. With several sides and none chosen, every standard is
 * used (a monorepo plan covers all sides). Returns { side, standards } or { error }.
 */
export function chooseStandards(project, options = {}) {
  const available = listStandards(project.standardsDir);
  const present = sidesPresent(available);
  const side = options.side ?? project.side ?? (present.length === 1 ? present[0] : null);
  if (side && present.length > 0 && !present.includes(side)) {
    return { error: `Unknown side "${side}". Standards exist for: ${present.join(', ')}.` };
  }

  const only = options.standards?.length ? options.standards : undefined;
  const { standards, unknown } = selectStandards(available, side, only);
  if (unknown.length > 0) return { error: `Unknown standard(s): ${unknown.join(', ')} (see specline/standards/)` };
  if (standards.length === 0) {
    return { error: 'Error: no standards found in specline/standards/. Add at least one .md file.' };
  }
  return { side, standards };
}
