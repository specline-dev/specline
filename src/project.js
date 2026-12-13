import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Resolves where things live for the project at <rootArg>.
 *
 * specline/config.json (optional):
 *   { "specs": "../acme-specs" }  specs live in another repo (path from this repo's root)
 *   { "role": "specs" }                this repo only holds specs, no standards or plans
 *   { "repos": ["../backend", "../frontend"] }  in the specs repo: every repo whose code is scanned for citations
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

  const specsRoot = config.specs ? resolve(root, config.specs) : root;

  // The list of code repos lives in the specs repo's config, so there is one place to edit.
  let specsConfig = config;
  let specsConfigName = 'specline/config.json';
  if (specsRoot !== root) {
    const specsConfigFile = join(specsRoot, 'specline', 'config.json');
    specsConfigName = specsConfigFile;
    specsConfig = {};
    if (existsSync(specsConfigFile)) {
      try {
        specsConfig = JSON.parse(readFileSync(specsConfigFile, 'utf8'));
      } catch (e) {
        return { error: `${specsConfigFile} is not valid JSON: ${e.message}` };
      }
    }
  }
  const repos = specsConfig.repos ?? [];
  if (!Array.isArray(repos) || !repos.every((r) => typeof r === 'string')) {
    return { error: `${specsConfigName}: "repos" must be a list of paths.` };
  }
  const isSpecsRepo = config.role === 'specs';
  // Where citations are looked for: the listed repos, plus this repo unless it only holds specs.
  const scanRoots = [...new Set([...(isSpecsRepo ? [] : [root]), ...repos.map((r) => resolve(specsRoot, r))])];
  return {
    root,
    base,
    config,
    isSpecsRepo,
    scanRoots,
    usesSpecsRepo: Boolean(config.specs),
    specsDir: join(specsRoot, 'specline', 'specs'),
    plansDir: join(base, 'specs'),
    standardsDir: join(base, 'standards'),
  };
}
