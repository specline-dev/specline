import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** First line of a plan.md that still holds the planning prompt instead of a written plan. */
export const PROMPT_MARKER = '<!-- specline:prompt - this file holds the planning instructions. Replace all of it with the plan. -->';

/** True if the plan file's text is still the planning prompt written by generate-plan. */
export const isPromptStub = (text) => text.trimStart().startsWith('<!-- specline:prompt');

/**
 * Resolves where things live for the project at <rootArg>.
 *
 * specline/config.json (optional):
 *   { "side": "backend" }              which side this repo implements
 *   { "specs": "../acme-specs" }  specs live in another repo (path from this repo's root)
 *   { "role": "specs" }                this repo only holds specs, no standards or plans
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
  if (config.side !== undefined && (typeof config.side !== 'string' || !config.side)) {
    return { error: 'specline/config.json: "side" must be a folder name under standards/, e.g. "backend".' };
  }
  if (config.specs !== undefined && typeof config.specs !== 'string') {
    return { error: 'specline/config.json: "specs" must be a path string.' };
  }
  if (config.role !== undefined && config.role !== 'specs') {
    return { error: 'specline/config.json: "role" can only be "specs".' };
  }

  const specsRoot = config.specs ? resolve(root, config.specs) : root;
  return {
    root,
    base,
    config,
    side: config.side ?? null,
    isSpecsRepo: config.role === 'specs',
    usesSpecsRepo: Boolean(config.specs),
    specsDir: join(specsRoot, 'specline', 'specs'),
    plansDir: join(base, 'specs'),
    standardsDir: join(base, 'standards'),
  };
}
