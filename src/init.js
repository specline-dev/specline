import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(PACKAGE, 'templates');
const SKILLS = join(PACKAGE, 'skills');
/** Where agents look for project skills: Claude Code reads .claude/skills; Cursor, Codex and Gemini CLI read .agents/skills. */
const SKILL_DIRS = ['.claude/skills', '.agents/skills'];

/**
 * monorepo:  one specline/ for backend and frontend, plus shared cross-cutting rules.
 * backend / frontend: one code repo; scaffolds only that folder of standards.
 * specs:     a specs-only repo (recommended for a two-repo project): no standards.
 */
export const SETUPS = {
  monorepo: { skip: [], config: null, skills: ['specline-new', 'specline-plan', 'specline-implement', 'specline-verify'] },
  backend: { skip: ['standards/frontend/', 'standards/shared.md'], config: null, skills: ['specline-new', 'specline-plan', 'specline-implement', 'specline-verify'] },
  frontend: { skip: ['standards/backend/', 'standards/shared.md'], config: null, skills: ['specline-new', 'specline-plan', 'specline-implement', 'specline-verify'] },
  specs: { skip: ['standards/'], config: { role: 'specs' }, skills: ['specline-new'] },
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
 * existing files there. `options.specs` (backend/frontend only) points this repo at a
 * separate specs repo, so no local specs are scaffolded. Also installs the skills into
 * .claude/skills/ and .agents/skills/ (not for options.skills === false), replacing any
 * existing copy: the skills are part of specline, so running init again updates them.
 * Returns a process exit code.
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

  const skip = definition.skip;
  const config = definition.config || options.specs ? { ...definition.config, ...(options.specs ? { specs: options.specs } : {}) } : null;
  const target = join(root, 'specline');
  let created = 0;
  let skipped = 0;
  let updated = 0;
  console.log(`Setup: ${setup}\n`);

  const write = (rel, content, base = target, label = `specline/${rel}`) => {
    const dest = join(base, rel);
    if (existsSync(dest)) {
      console.log(`  skip    ${label} (exists)`);
      skipped++;
      return;
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content);
    console.log(`  create  ${label}`);
    created++;
  };

  for (const file of walk(TEMPLATES)) {
    const rel = relative(TEMPLATES, file).replaceAll('\\', '/');
    if (skip.some((prefix) => rel.startsWith(prefix))) continue;
    write(rel, readFileSync(file));
  }
  if (!options.specs && !existsSync(join(target, 'specs'))) {
    mkdirSync(join(target, 'specs'), { recursive: true });
    console.log('  create  specline/specs/');
    created++;
  }
  if (config) write('config.json', `${JSON.stringify(config, null, 2)}\n`);

  if (options.skills !== false) {
    for (const dir of SKILL_DIRS) {
      for (const name of definition.skills) {
        const rel = `${dir}/${name}/SKILL.md`;
        const dest = join(root, rel);
        const content = readFileSync(join(SKILLS, name, 'SKILL.md'));
        if (!existsSync(dest)) {
          mkdirSync(dirname(dest), { recursive: true });
          writeFileSync(dest, content);
          console.log(`  create  ${rel}`);
          created++;
        } else if (!readFileSync(dest).equals(content)) {
          writeFileSync(dest, content);
          console.log(`  update  ${rel}`);
          updated++;
        } else {
          console.log(`  current ${rel}`);
        }
      }
    }
  }

  console.log(`\nDone: ${created} created, ${updated} updated, ${skipped} skipped.`);
  if (options.specs && !existsSync(resolve(root, options.specs))) {
    console.log(`Note: specs path "${options.specs}" does not exist yet. Clone or create the specs repo there.`);
  }
  if (created > 0) {
    console.log(
      setup === 'specs' || options.specs
        ? 'Next: ask your agent to write a spec (the specline-new skill).'
        : 'Next: edit specline/standards/, then ask your agent to write a spec (the specline-new skill).',
    );
  }
  return 0;
}
