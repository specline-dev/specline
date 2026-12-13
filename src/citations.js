import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

/** Folders never scanned for tests (build output, dependencies, tool folders). */
const IGNORED_DIRS = new Set([
  '.git', '.idea', '.vscode', '.claude', '.agents', '.gradle', '.mvn', '.next',
  'node_modules', 'target', 'build', 'dist', 'out', 'coverage', 'specline', 'openspec',
]);

const CODE_EXTENSIONS = new Set([
  '.java', '.kt', '.scala', '.groovy', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx',
  '.py', '.go', '.rb', '.cs', '.rs', '.php', '.swift', '.feature',
]);
const MAX_FILE_BYTES = 1024 * 1024;
const ID = '[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*';
// "spec:" must start a word, so "inspec: a/b/c" is not a citation
const CITATION = new RegExp(`(?<![\\w-])spec:\\s*(${ID})`, 'g');

/** Scans source files for "spec: <id>" citations. Returns Map<id, relative file paths>. */
export function findCitations(root) {
  const citations = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (IGNORED_DIRS.has(name)) continue;
      const full = join(dir, name);
      let stats;
      try {
        stats = statSync(full);
      } catch {
        continue; // broken symlink or unreadable entry
      }
      if (stats.isDirectory()) walk(full);
      else if (CODE_EXTENSIONS.has(extname(name)) && stats.size <= MAX_FILE_BYTES) {
        const text = readFileSync(full, 'utf8');
        for (const m of text.matchAll(CITATION)) {
          const files = citations.get(m[1]) ?? [];
          const file = relative(root, full).replaceAll('\\', '/');
          if (!files.includes(file)) files.push(file);
          citations.set(m[1], files);
        }
      }
    }
  };
  walk(root);
  return citations;
}

/**
 * Scans several repos and merges their citations. With more than one root, file paths are
 * prefixed with the repo folder name. Roots that do not exist are skipped.
 */
export function findAllCitations(roots) {
  const merged = new Map();
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const [id, files] of findCitations(root)) {
      const list = merged.get(id) ?? [];
      for (const f of files) list.push(roots.length > 1 ? `${basename(root)}/${f}` : f);
      merged.set(id, list);
    }
  }
  return merged;
}

/**
 * Compares a spec's scenarios with the tests that cite them.
 * Pure function: returns { covered, missing, orphans }.
 */
export function compare(scenarios, citations, capability) {
  const ids = new Set(scenarios.map((s) => s.id));
  return {
    covered: scenarios.filter((s) => citations.has(s.id)),
    missing: scenarios.filter((s) => !citations.has(s.id)),
    orphans: [...citations.keys()].filter((id) => id.startsWith(`${capability}/`) && !ids.has(id)),
  };
}
