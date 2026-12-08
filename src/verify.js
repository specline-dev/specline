import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { validateSpec } from './check.js';
import { scenarioIds } from './scenarios.js';
import { IGNORED_DIRS } from './tree.js';

const CODE_EXTENSIONS = new Set([
  '.java', '.kt', '.scala', '.groovy', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx',
  '.py', '.go', '.rb', '.cs', '.rs', '.php', '.swift', '.feature',
]);
const MAX_FILE_BYTES = 1024 * 1024;
const CITATION = /specline:\s*([a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*)/g;

/** Scans source files for "specline: <id>" citations. Returns Map<id, relative file paths>. */
export function findCitations(root) {
  const citations = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (IGNORED_DIRS.has(name)) continue;
      const full = join(dir, name);
      const stats = statSync(full);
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

/** Reports which scenarios have tests. Returns 1 if any is missing or any citation is orphaned. */
export function verifySpec(capability, rootArg = '.') {
  if (!capability) {
    console.error('Usage: specline verify-spec <capability> [dir]');
    return 1;
  }

  const root = resolve(rootArg);
  const specFile = join(root, 'specline', 'specs', capability, 'spec.md');
  if (!existsSync(specFile)) {
    console.error(`No spec found at specline/specs/${capability}/spec.md`);
    return 1;
  }

  const spec = readFileSync(specFile, 'utf8');
  const errors = validateSpec(spec).filter((i) => i.level === 'error');
  if (errors.length > 0) {
    console.error(`Fix the spec first (run "specline check"):`);
    for (const e of errors) console.error(`  ERROR  ${e.message}`);
    return 1;
  }

  const scenarios = scenarioIds(spec, capability);
  const citations = findCitations(root);
  const { covered, missing, orphans } = compare(scenarios, citations, capability);

  let currentRequirement = null;
  for (const s of scenarios) {
    if (s.requirement !== currentRequirement) {
      currentRequirement = s.requirement;
      console.log(`\n${s.requirement}`);
    }
    const files = citations.get(s.id);
    if (files) console.log(`  ok       ${s.scenario}  (${files.join(', ')})`);
    else console.log(`  MISSING  ${s.scenario}\n           cite: specline: ${s.id}`);
  }
  for (const id of orphans) {
    console.log(`\n  ORPHAN   ${id}  (cited in ${citations.get(id).join(', ')}, but no such scenario)`);
  }

  console.log(
    `\n${capability}: ${covered.length}/${scenarios.length} scenarios have tests, ${missing.length} missing, ${orphans.length} orphaned.`,
  );
  return missing.length > 0 || orphans.length > 0 ? 1 : 0;
}
