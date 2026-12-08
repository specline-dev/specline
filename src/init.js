import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

/**
 * monorepo:  one specline/ for backend and frontend, plus shared cross-cutting rules.
 * backend / frontend: one code repo; scaffolds only that side's standards.
 * specs:     a specs-only repo (recommended for a two-repo project): no standards.
 */
export const SETUPS = {
  monorepo: { skip: [], config: null },
  backend: { skip: ['standards/frontend/', 'standards/shared.md'], config: { side: 'backend' } },
  frontend: { skip: ['standards/backend/', 'standards/shared.md'], config: { side: 'frontend' } },
  specs: { skip: ['standards/', 'specs/example-capability/plan.md'], config: { role: 'specs' } },
};

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

/**
 * Copies templates/ into <root>/specline/ for the chosen setup. Never overwrites
 * existing files. `options.specs` (backend/frontend only) points this repo at a
 * separate specs repo, so no local specs are scaffolded. Returns a process exit code.
 */
export function init(rootArg = '.', setup = 'monorepo', options = {}) {
  const definition = SETUPS[setup];
  if (!definition) {
    console.error(`Unknown setup "${setup}". Use one of: ${Object.keys(SETUPS).join(', ')}.`);
    return 1;
  }
  if (options.specs && !['backend', 'frontend'].includes(setup)) {
    console.error('--specs only applies to the backend and frontend setups.');
    return 1;
  }

  const root = resolve(rootArg);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`Not a directory: ${root}`);
    return 1;
  }

  const skip = [...definition.skip, ...(options.specs ? ['specs/'] : [])];
  const config = definition.config ? { ...definition.config, ...(options.specs ? { specs: options.specs } : {}) } : null;
  const target = join(root, 'specline');
  let created = 0;
  let skipped = 0;
  console.log(`Setup: ${setup}\n`);

  const write = (rel, content) => {
    const dest = join(target, rel);
    if (existsSync(dest)) {
      console.log(`  skip    specline/${rel} (exists)`);
      skipped++;
      return;
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content);
    console.log(`  create  specline/${rel}`);
    created++;
  };

  for (const file of walk(TEMPLATES)) {
    const rel = relative(TEMPLATES, file).replaceAll('\\', '/');
    if (skip.some((prefix) => rel.startsWith(prefix))) continue;
    write(rel, readFileSync(file));
  }
  if (config) write('config.json', `${JSON.stringify(config, null, 2)}\n`);

  console.log(`\nDone: ${created} created, ${skipped} skipped.`);
  if (options.specs && !existsSync(resolve(root, options.specs))) {
    console.log(`Note: specs path "${options.specs}" does not exist yet. Clone or create the specs repo there.`);
  }
  if (created > 0) {
    console.log(
      setup === 'specs'
        ? 'Next: add specs with "specline new <capability>".'
        : 'Next: edit specline/standards/, then run "specline check".',
    );
  }
  return 0;
}
