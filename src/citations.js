import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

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

/** Scenario ids listed under "## Not in this repo" in a plan. */
export function notInThisRepo(planText) {
  const ids = new Set();
  let inSection = false;
  for (const line of planText.split(/\r?\n/)) {
    if (/^##\s/.test(line)) inSection = /^##\s+Not in this repo\s*$/i.test(line);
    else if (inSection) for (const m of line.matchAll(new RegExp(ID, 'g'))) ids.add(m[0]);
  }
  return ids;
}

/**
 * Compares a spec's scenarios with the tests that cite them. Scenarios the plan lists
 * as not in this repo (and that no test here cites) are not applicable.
 * Pure function: returns { covered, missing, notHere, orphans }.
 */
export function compare(scenarios, citations, capability, notHere = new Set()) {
  const ids = new Set(scenarios.map((s) => s.id));
  const applicable = (s) => citations.has(s.id) || !notHere.has(s.id);
  return {
    covered: scenarios.filter((s) => citations.has(s.id)),
    missing: scenarios.filter((s) => !citations.has(s.id) && applicable(s)),
    notHere: scenarios.filter((s) => !applicable(s)),
    orphans: [...citations.keys()].filter((id) => id.startsWith(`${capability}/`) && !ids.has(id)),
  };
}
