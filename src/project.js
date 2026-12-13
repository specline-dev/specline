import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Resolves where things live for the project at <rootArg>.
 *
 * specline/config.json (optional):
 *   { "specs": "../acme-specs" }  specs live in another repo (path from this repo's root)
 *   { "role": "specs" }                this repo only holds specs, no standards or plans
 *   { "notInThisRepo": ["cap/req/scenario"] }  scenario ids another repo implements; check skips them
 *
 * Specs are read from `specsDir`. Standards and plans always belong to this repo.
 * Returns { error } if the config is invalid.
 */
export function loadProject(rootArg = '.') {
  const root = resolve(rootArg);
  const base = join(root, 'specline');
  const configFile = join(base, 'config.json');

  let config = {};
  if (existsSync(configFile)) {
    try {
      config = JSON.parse(readFileSync(configFile, 'utf8'));
    } catch (e) {
      return { error: `specline/config.json is not valid JSON: ${e.message}` };
    }
  }
  if (config.specs !== undefined && typeof config.specs !== 'string') {
    return { error: 'specline/config.json: "specs" must be a path string.' };
  }
  if (config.role !== undefined && config.role !== 'specs') {
    return { error: 'specline/config.json: "role" can only be "specs".' };
  }

  if (
    config.notInThisRepo !== undefined &&
    !(Array.isArray(config.notInThisRepo) && config.notInThisRepo.every((id) => typeof id === 'string'))
  ) {
    return { error: 'specline/config.json: "notInThisRepo" must be a list of scenario ids.' };
  }

  const specsRoot = config.specs ? resolve(root, config.specs) : root;
  return {
    root,
    base,
    config,
    notHere: new Set(config.notInThisRepo ?? []),
    isSpecsRepo: config.role === 'specs',
    usesSpecsRepo: Boolean(config.specs),
    specsDir: join(specsRoot, 'specline', 'specs'),
    plansDir: join(base, 'specs'),
    standardsDir: join(base, 'standards'),
  };
}
