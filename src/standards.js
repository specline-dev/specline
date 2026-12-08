import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const SIDES = ['backend', 'frontend'];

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

/** Sides (backend / frontend) that have at least one standards file. */
export function sidesPresent(available) {
  return SIDES.filter((side) => available.some((s) => s.name.startsWith(`${side}/`)));
}

/**
 * Chooses the standards for one plan. By default: every file of the given side plus
 * flat files (shared, security, ...). `only` narrows it to named standards, where a
 * bare name such as "database" resolves to "<side>/database" first, then to a flat file.
 * Returns { standards, unknown }.
 */
export function selectStandards(available, side, only) {
  if (!only) {
    return {
      standards: available.filter((s) => !s.name.includes('/') || (side && s.name.startsWith(`${side}/`))),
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
