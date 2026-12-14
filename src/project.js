import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Resolves where things live for the project at <rootArg>.
 *
 * specline/config.json (optional):
 *   { "specs": "../acme-specs" }  specs live in another repo (path from this repo's root)
 *   { "role": "specs" }                this repo only holds specs, no standards or plans
 *   { "repos": ["../backend", "../frontend"] }  in the specs repo: every repo whose code is scanned for citations
 *   { "testedIn": { "cap/req/scn": ["../backend"] } }  optional: repos that must each cite a scenario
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
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { error: 'specline/config.json must contain a JSON object.' };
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
      if (!specsConfig || typeof specsConfig !== 'object' || Array.isArray(specsConfig)) {
        return { error: `${specsConfigFile} must contain a JSON object.` };
      }
    }
  }
  const repos = specsConfig.repos ?? [];
  if (!Array.isArray(repos) || !repos.every((r) => typeof r === 'string')) {
    return { error: `${specsConfigName}: "repos" must be a list of paths.` };
  }
  const repoPaths = new Map(repos.map((repo) => [resolve(specsRoot, repo), repo]));
  const isSpecsRepo = config.role === 'specs';
  const testedIn = new Map();
  if (specsConfig.testedIn !== undefined) {
    const declared = specsConfig.testedIn;
    if (!declared || typeof declared !== 'object' || Array.isArray(declared)) {
      return { error: `${specsConfigName}: "testedIn" must map scenario ids to lists of repo paths.` };
    }
    const scenarioId = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
    for (const [id, paths] of Object.entries(declared)) {
      if (!scenarioId.test(id)) {
        return { error: `${specsConfigName}: "testedIn" has an invalid scenario id: ${id}.` };
      }
      if (!Array.isArray(paths) || paths.length === 0 || !paths.every((p) => typeof p === 'string' && p.length > 0)) {
        return { error: `${specsConfigName}: testedIn["${id}"] must be a non-empty list of repo paths.` };
      }
      const resolved = paths.map((p) => resolve(specsRoot, p));
      if (new Set(resolved).size !== resolved.length) {
        return { error: `${specsConfigName}: testedIn["${id}"] lists a repo more than once.` };
      }
      for (const repo of resolved) {
        if (!repoPaths.has(repo)) {
          return { error: `${specsConfigName}: testedIn["${id}"] names a repo that is not listed in "repos"; add it there.` };
        }
        if (isSpecsRepo && repo === specsRoot) {
          return { error: `${specsConfigName}: testedIn["${id}"] must name a code repo, not the specs repo.` };
        }
      }
      testedIn.set(id, resolved);
    }
  }
  // Where citations are looked for: the listed repos, plus this repo unless it only holds specs.
  const scanRoots = [...new Set([...(isSpecsRepo ? [] : [root]), ...repoPaths.keys()])];
  const repoLabels = new Map(repoPaths);
  if (!isSpecsRepo && !repoLabels.has(root)) {
    repoLabels.set(root, relative(specsRoot, root).replaceAll('\\', '/') || '.');
  }
  return {
    root,
    base,
    specsRoot,
    config,
    isSpecsRepo,
    scanRoots,
    testedIn,
    repoLabels,
    testedInLocation: specsConfigName,
    usesSpecsRepo: Boolean(config.specs),
    specsDir: join(specsRoot, 'specline', 'specs'),
    plansDir: join(base, 'specs'),
    standardsDir: join(base, 'standards'),
  };
}
