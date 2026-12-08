import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** A standard name is a kebab-case file path without ".md", e.g. "backend/coding". */
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;

export const isValidStandardName = (name) => NAME.test(name);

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
