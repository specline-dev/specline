import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

/**
 * Copies templates/ into <root>/specline/. Never overwrites existing files.
 * Returns a process exit code.
 */
export function init(rootArg = '.') {
  const root = resolve(rootArg);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`Not a directory: ${root}`);
    return 1;
  }

  const target = join(root, 'specline');
  let created = 0;
  let skipped = 0;

  for (const file of walk(TEMPLATES)) {
    const rel = relative(TEMPLATES, file);
    const dest = join(target, rel);
    if (existsSync(dest)) {
      console.log(`  skip    specline/${rel.replaceAll('\\', '/')} (exists)`);
      skipped++;
      continue;
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, readFileSync(file));
    console.log(`  create  specline/${rel.replaceAll('\\', '/')}`);
    created++;
  }

  console.log(`\nDone: ${created} created, ${skipped} skipped.`);
  if (created > 0) console.log('Next: edit specline/standards/, then run "specline check".');
  return 0;
}
