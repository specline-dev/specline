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
const CITATION = new RegExp(`specline:\\s*(${ID})`, 'g');

/** Words that suggest a test checks an outcome. A heuristic, so a miss only warns. */
const ASSERTION = /assert|expect|verify|toBe|toEqual|toHave|toThrow|raises|throws|\.fail|t\.(Error|Fatal)|\bThen\b/i;
const ADJACENT_LINES = 3; // citations this close share one test
const WINDOW_LINES = 40; // how far after a citation to look for an assertion

/** Ids in a file whose citation is not followed by anything that looks like an assertion. */
function weakIds(text) {
  const lines = text.split(/\r?\n/);
  const cited = []; // { id, line }
  lines.forEach((line, i) => {
    for (const m of line.matchAll(CITATION)) cited.push({ id: m[1], line: i });
  });
  const groups = [];
  for (const c of cited) {
    const last = groups.at(-1);
    if (last && c.line - last.last <= ADJACENT_LINES) {
      last.last = c.line;
      last.ids.push(c.id);
    } else groups.push({ first: c.line, last: c.line, ids: [c.id] });
  }
  const weak = [];
  groups.forEach((g, i) => {
    const end = Math.min(g.last + WINDOW_LINES, (groups[i + 1]?.first ?? lines.length) - 1);
    if (!ASSERTION.test(lines.slice(g.first, end + 1).join('\n'))) weak.push(...g.ids);
  });
  return weak;
}

/**
 * Scans source files for "specline: <id>" citations. Returns Map<id, relative file paths>.
 * If given a Set, fills it with the ids whose every citation has no assertion nearby.
 */
export function findCitations(root, weak = new Set()) {
  const strong = new Set();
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
        const weakHere = new Set(weakIds(text));
        for (const m of text.matchAll(CITATION)) {
          if (weakHere.has(m[1])) weak.add(m[1]);
          else strong.add(m[1]);
          const files = citations.get(m[1]) ?? [];
          const file = relative(root, full).replaceAll('\\', '/');
          if (!files.includes(file)) files.push(file);
          citations.set(m[1], files);
        }
      }
    }
  };
  walk(root);
  for (const id of strong) weak.delete(id);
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
