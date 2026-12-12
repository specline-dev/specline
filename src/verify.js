import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { validateSpec } from './check.js';
import { isPromptStub, loadProject } from './project.js';
import { scenarioIds } from './scenarios.js';
import { IGNORED_DIRS } from './tree.js';

const CODE_EXTENSIONS = new Set([
  '.java', '.kt', '.scala', '.groovy', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx',
  '.py', '.go', '.rb', '.cs', '.rs', '.php', '.swift', '.feature',
]);
const MAX_FILE_BYTES = 1024 * 1024;
const ID = '[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*';
const CITATION = new RegExp(`specline:\\s*(${ID})`, 'g');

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

/** Loads the spec, plan and citations and compares them. Returns { error } or the analysis. */
function analyze(capability, rootArg) {
  const project = loadProject(rootArg);
  if (project.error) return { error: project.error };
  if (project.isSpecsRepo) {
    return { error: 'This is a specs-only repo. Run verify from a code repo that points at it.' };
  }

  const specFile = join(project.specsDir, capability, 'spec.md');
  if (!existsSync(specFile)) return { error: `No spec found at ${specFile}` };

  const spec = readFileSync(specFile, 'utf8');
  const errors = validateSpec(spec).filter((i) => i.level === 'error');
  if (errors.length > 0) {
    return { error: ['Fix the spec first (run "specline check"):', ...errors.map((e) => `  ERROR  ${e.message}`)].join('\n') };
  }

  const planFile = join(project.plansDir, capability, 'plan.md');
  const planText = existsSync(planFile) ? readFileSync(planFile, 'utf8') : null;
  const plan = planText && !isPromptStub(planText) ? planText : null;
  const scenarios = scenarioIds(spec, capability);
  const citations = findCitations(project.root);
  const result = compare(scenarios, citations, capability, plan ? notInThisRepo(plan) : new Set());
  return { project, spec, plan, scenarios, citations, result };
}

/** The mechanical report as text: one line per scenario, then orphans and a summary. */
export function renderReport(capability, { scenarios, citations, result }) {
  const { covered, missing, notHere, orphans } = result;
  const out = [];
  let currentRequirement = null;
  for (const s of scenarios) {
    if (s.requirement !== currentRequirement) {
      currentRequirement = s.requirement;
      out.push('', s.requirement);
    }
    const files = citations.get(s.id);
    if (files) out.push(`  ok       ${s.scenario}  (${files.join(', ')})`);
    else if (notHere.some((n) => n.id === s.id)) out.push(`  n/a      ${s.scenario}  (not in this repo, per plan.md)`);
    else out.push(`  MISSING  ${s.scenario}`, `           cite: specline: ${s.id}`);
  }
  for (const id of orphans) {
    out.push('', `  ORPHAN   ${id}  (cited in ${citations.get(id).join(', ')}, but no such scenario)`);
  }
  const applicableCount = scenarios.length - notHere.length;
  out.push(
    '',
    `${capability}: ${covered.length}/${applicableCount} applicable scenarios have tests, ${missing.length} missing, ${orphans.length} orphaned` +
      (notHere.length > 0 ? `, ${notHere.length} not in this repo.` : '.'),
  );
  return out.join('\n');
}

/** Reports which scenarios have tests. Returns 1 if any is missing or any citation is orphaned. */
export function verifySpec(capability, rootArg = '.') {
  if (!capability) {
    console.error('Usage: specline verify <capability> [dir]');
    return 1;
  }
  const found = analyze(capability, rootArg);
  if (found.error) {
    console.error(found.error);
    return 1;
  }

  console.log(renderReport(capability, found));
  console.log('specline does not run tests. Run your test suite to confirm they pass.');
  return found.result.missing.length > 0 || found.result.orphans.length > 0 ? 1 : 0;
}
