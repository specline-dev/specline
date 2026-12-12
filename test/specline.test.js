import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { init as realInit } from '../src/init.js';
import { buildSpecTemplate, newCapability } from '../src/new.js';
import { check, validateSpec } from '../src/check.js';
import { buildPrompt, generatePlan } from '../src/plan.js';
import { isPromptStub, loadProject } from '../src/project.js';
import { scenarioIds } from '../src/scenarios.js';
import { selectStandards } from '../src/standards.js';
import { projectTree } from '../src/tree.js';
import { compare, findCitations, notInThisRepo, verifySpec } from '../src/verify.js';

const quiet = async (fn) => {
  const log = console.log;
  const error = console.error;
  console.log = console.error = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
    console.error = error;
  }
};

/** Runs fn quietly and captures what it writes to stdout. */
const capture = async (fn) => {
  const chunks = [];
  const write = process.stdout.write;
  process.stdout.write = (c) => (chunks.push(String(c)), true);
  try {
    const code = await quiet(fn);
    return { code, out: chunks.join('') };
  } finally {
    process.stdout.write = write;
  }
};

/** init, then drop in an "example-capability" spec for tests that need a ready spec (not for repos pointing at a specs repo). */
const init = (dir, setup, options) => {
  const code = realInit(dir, setup, options);
  if (code === 0 && !options?.specs) {
    mkdirSync(join(dir, 'specline/specs/example-capability'), { recursive: true });
    writeFileSync(join(dir, 'specline/specs/example-capability/spec.md'), VALID);
  }
  return code;
};

const dirs = [];
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'specline-'));
  dirs.push(dir);
  return dir;
};
test.after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const read = (...parts) => readFileSync(join(...parts), 'utf8');
const posix = (path) => path.split(sep).join('/');

const VALID = `# Thing

## Purpose

Does a thing.

### Requirement: Works
The system SHALL work.

#### Scenario: Happy
- **WHEN** used
- **THEN** it works
`;

const SPEC_WITH_TWO = `# Thing

## Purpose

Does a thing.

### Requirement: Link expiry
The system SHALL reject reset links older than 30 minutes.

#### Scenario: Expired link rejected
- **WHEN** an expired link is used
- **THEN** it is rejected

#### Scenario: Fresh link accepted
- **WHEN** a link under 30 minutes old is used
- **THEN** the password is changed
`;

/** A specs repo containing one valid capability, and a backend repo pointing at it. */
const twoRepos = async (capability = 'password-reset', spec = SPEC_WITH_TWO) => {
  const specsRepo = tmp();
  const code = tmp();
  await quiet(() => init(specsRepo, 'specs'));
  mkdirSync(join(specsRepo, 'specline/specs', capability), { recursive: true });
  writeFileSync(join(specsRepo, 'specline/specs', capability, 'spec.md'), spec);
  await quiet(() => init(code, 'backend', { specs: specsRepo }));
  return { specsRepo, code };
};

// ---- init ----------------------------------------------------------------

test('monorepo setup scaffolds both sides and shared rules, but no spec', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'monorepo'));
  for (const f of ['backend/coding.md', 'backend/database.md', 'backend/testing.md', 'frontend/coding.md', 'shared.md']) {
    assert.ok(existsSync(join(dir, 'specline/standards', f)), f);
  }
  assert.ok(!existsSync(join(dir, 'specline/config.json')));
  assert.equal(await quiet(() => check(dir)), 0);
});

test('backend and frontend setups scaffold one side and record it in config', async () => {
  const backend = tmp();
  await quiet(() => init(backend, 'backend'));
  assert.ok(existsSync(join(backend, 'specline/standards/backend/database.md')));
  assert.ok(!existsSync(join(backend, 'specline/standards/frontend')));
  assert.ok(!existsSync(join(backend, 'specline/standards/shared.md')));
  assert.deepEqual(JSON.parse(read(backend, 'specline/config.json')), { side: 'backend' });
  assert.equal(await quiet(() => check(backend)), 0);

  const frontend = tmp();
  await quiet(() => init(frontend, 'frontend'));
  assert.ok(existsSync(join(frontend, 'specline/standards/frontend/coding.md')));
  assert.ok(!existsSync(join(frontend, 'specline/standards/backend')));
  assert.equal(await quiet(() => check(frontend)), 0);
});

test('specs setup scaffolds specs only and passes check without standards', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'specs'));
  assert.ok(!existsSync(join(dir, 'specline/standards')));
  assert.deepEqual(JSON.parse(read(dir, 'specline/config.json')), { role: 'specs' });
  assert.equal(await quiet(() => check(dir)), 0);
});

test('a code repo with --specs gets no local specs and records the path', async () => {
  const { code, specsRepo } = await twoRepos();
  assert.ok(!existsSync(join(code, 'specline/specs')));
  assert.deepEqual(JSON.parse(read(code, 'specline/config.json')), { side: 'backend', specs: specsRepo });
});

test('init rejects an unknown setup and --specs on the wrong setups', async () => {
  const dir = tmp();
  assert.equal(await quiet(() => init(dir, 'nope')), 1);
  assert.equal(await quiet(() => init(dir, 'monorepo', { specs: '../x' })), 1);
  assert.equal(await quiet(() => init(dir, 'specs', { specs: '../x' })), 1);
  assert.ok(!existsSync(join(dir, 'specline')));
});

test('init does not overwrite existing files', async () => {
  const dir = tmp();
  mkdirSync(join(dir, 'specline/standards/backend'), { recursive: true });
  const file = join(dir, 'specline/standards/backend/coding.md');
  writeFileSync(file, 'mine');
  await quiet(() => init(dir, 'backend'));
  assert.equal(readFileSync(file, 'utf8'), 'mine');
});

// ---- project config ------------------------------------------------------

test('loadProject resolves local specs and a specs repo, and rejects bad config', async () => {
  const local = tmp();
  await quiet(() => init(local, 'backend'));
  const p = loadProject(local);
  assert.equal(p.usesSpecsRepo, false);
  assert.equal(p.specsDir, join(local, 'specline', 'specs'));

  const { code, specsRepo } = await twoRepos();
  const viaSpecsRepo = loadProject(code);
  assert.equal(viaSpecsRepo.usesSpecsRepo, true);
  assert.equal(viaSpecsRepo.specsDir, join(specsRepo, 'specline', 'specs'));
  assert.equal(viaSpecsRepo.plansDir, join(code, 'specline', 'specs'));

  writeFileSync(join(code, 'specline/config.json'), '{ nope');
  assert.match(loadProject(code).error, /not valid JSON/);
  writeFileSync(join(code, 'specline/config.json'), '{"side":3}');
  assert.match(loadProject(code).error, /side/);
});

// ---- check / validateSpec ------------------------------------------------

test('check passes on a code repo pointing at a valid specs repo', async () => {
  const { code } = await twoRepos();
  assert.equal(await quiet(() => check(code)), 0);
});

test('check fails when the specs path does not exist', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend', { specs: join(dir, 'missing-specs') }));
  assert.equal(await quiet(() => check(dir)), 1);
});

test('check fails without a specline folder, a spec.md, or a kebab-case name', async () => {
  const empty = tmp();
  assert.equal(await quiet(() => check(empty)), 1);

  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  mkdirSync(join(dir, 'specline/specs/Bad_Name'));
  assert.equal(await quiet(() => check(dir)), 1);
});

test('check fails when a code repo has no standards folder', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  rmSync(join(dir, 'specline/standards'), { recursive: true, force: true });
  assert.equal(await quiet(() => check(dir)), 1);
});

test('valid spec has no issues', () => {
  assert.deepEqual(validateSpec(VALID), []);
});

test('requirement without scenario is an error', () => {
  const text = VALID.replace(/#### Scenario[\s\S]*$/, '');
  assert.ok(validateSpec(text).some((i) => i.level === 'error' && /no scenarios/.test(i.message)));
});

test('requirement without SHALL/MUST is an error', () => {
  const text = VALID.replace('SHALL work', 'works');
  assert.ok(validateSpec(text).some((i) => /SHALL\/MUST/.test(i.message)));
});

test('scenario without THEN is an error', () => {
  const text = VALID.replace('- **THEN** it works', '- it works');
  assert.ok(validateSpec(text).some((i) => /no THEN/.test(i.message)));
});

test('wrong heading level for scenario is an error', () => {
  const text = VALID.replace('#### Scenario: Happy', '### Scenario: Happy');
  assert.ok(validateSpec(text).some((i) => /malformed heading/.test(i.message)));
});

test('duplicate requirement names are an error', () => {
  const text = `${VALID}\n### Requirement: Works\nThe system SHALL work again.\n\n#### Scenario: Again\n- **WHEN** x\n- **THEN** y\n`;
  assert.ok(validateSpec(text).some((i) => /duplicate/.test(i.message)));
});

test('requirement names that differ only in punctuation or case are an error (same id)', () => {
  const text = `${VALID}\n### Requirement: WORKS!\nThe system SHALL work again.\n\n#### Scenario: Again\n- **WHEN** x\n- **THEN** y\n`;
  assert.ok(validateSpec(text).some((i) => /duplicate requirement/.test(i.message)));
});

test('duplicate scenario names within a requirement are an error', () => {
  const text = SPEC_WITH_TWO.replace('Fresh link accepted', 'Expired link rejected');
  assert.ok(validateSpec(text).some((i) => /duplicate scenario/.test(i.message)));
});

test('the retired Standards line only produces a warning', () => {
  const issues = validateSpec(VALID.replace('# Thing', '# Thing\nStandards: backend/coding'));
  assert.ok(issues.every((i) => i.level === 'warning'));
  assert.ok(issues.some((i) => /no longer used/.test(i.message)));
});

// ---- new -----------------------------------------------------------------

test('new creates a spec that passes check with only a TODO warning', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  assert.equal(await quiet(() => newCapability('password-reset', dir)), 0);
  const text = read(dir, 'specline/specs/password-reset/spec.md');
  assert.match(text, /^# Password Reset\n/);
  assert.doesNotMatch(text, /Standards:/);
  const issues = validateSpec(text);
  assert.ok(issues.every((i) => i.level === 'warning'));
  assert.ok(issues.some((i) => /TODO/.test(i.message)));
  assert.equal(await quiet(() => check(dir)), 0);
});

test('new in a code repo creates the spec in the specs repo', async () => {
  const { code, specsRepo } = await twoRepos();
  assert.equal(await quiet(() => newCapability('email-change', code)), 0);
  assert.ok(existsSync(join(specsRepo, 'specline/specs/email-change/spec.md')));
  assert.ok(!existsSync(join(code, 'specline/specs/email-change')));
});

test('new refuses bad names, existing capabilities and a missing specline folder', async () => {
  const dir = tmp();
  assert.equal(await quiet(() => newCapability('password-reset', dir)), 1);
  await quiet(() => init(dir, 'backend'));
  assert.equal(await quiet(() => newCapability('Password_Reset', dir)), 1);
  assert.equal(await quiet(() => newCapability('../escape', dir)), 1);
  assert.equal(await quiet(() => newCapability(undefined, dir)), 1);
  assert.equal(await quiet(() => newCapability('password-reset', dir)), 0);
  assert.equal(await quiet(() => newCapability('password-reset', dir)), 1);
});

test('starter template has a title and TODO markers', () => {
  const text = buildSpecTemplate('password-reset');
  assert.match(text, /^# Password Reset/);
  assert.match(text, /TODO/);
});

// ---- scenarios / tree ----------------------------------------------------

test('scenario ids are derived from capability, requirement and scenario headings', () => {
  assert.deepEqual(
    scenarioIds(SPEC_WITH_TWO, 'password-reset').map((s) => s.id),
    [
      'password-reset/link-expiry/expired-link-rejected',
      'password-reset/link-expiry/fresh-link-accepted',
    ],
  );
});

test('project tree skips ignored directories and truncates', () => {
  const dir = tmp();
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'target'), { recursive: true });
  for (let i = 0; i < 5; i++) writeFileSync(join(dir, 'src', `f${i}.txt`), '');
  const tree = projectTree(dir);
  assert.match(tree, /src\//);
  assert.doesNotMatch(tree, /target/);
  assert.match(projectTree(dir, { maxEntries: 2 }), /truncated/);
});

// ---- standards selection -------------------------------------------------

const ALL = ['backend/coding', 'backend/database', 'backend/testing', 'frontend/coding', 'shared'].map((name) => ({ name, text: name }));

test('selectStandards takes the side plus flat files by default', () => {
  const { standards } = selectStandards(ALL, 'backend');
  assert.deepEqual(standards.map((s) => s.name), ['backend/coding', 'backend/database', 'backend/testing', 'shared']);
});

test('selectStandards narrows by bare name, full name and reports unknown', () => {
  const { standards, unknown } = selectStandards(ALL, 'backend', ['database', 'shared', 'nope']);
  assert.deepEqual(standards.map((s) => s.name), ['backend/database', 'shared']);
  assert.deepEqual(unknown, ['nope']);
  assert.deepEqual(selectStandards(ALL, 'backend', ['frontend/coding']).standards.map((s) => s.name), ['frontend/coding']);
});

// ---- plan -------------------------------------------------------

/** Runs plan quietly and returns the exit code and the plan.md it wrote. */
const runPlan = async (capability, dir, options) => {
  const code = await quiet(() => generatePlan(capability, dir, options));
  const file = join(dir, 'specline/specs', capability, 'plan.md');
  return { code, out: existsSync(file) ? readFileSync(file, 'utf8') : '' };
};

test('plan reads the spec from the specs repo and injects only this repo side', async () => {
  const { code } = await twoRepos('password-reset');
  writeFileSync(join(code, 'specline/standards/backend/coding.md'), 'BACKEND-CODING-MARKER');
  const { code: exit, out } = await runPlan('password-reset', code);
  assert.equal(exit, 0);
  assert.match(out, /BACKEND-CODING-MARKER/);
  assert.match(out, /Expired link rejected/);
  assert.match(out, /the backend side/);
  assert.match(out, /Not in this repo/);
  assert.match(out, /password-reset\/link-expiry\/expired-link-rejected/);
});

test('plan --standards narrows what is injected', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  writeFileSync(join(dir, 'specline/standards/backend/coding.md'), 'CODING-MARKER');
  writeFileSync(join(dir, 'specline/standards/backend/database.md'), 'DB-MARKER');
  const { code, out } = await runPlan('example-capability', dir, { standards: ['database'] });
  assert.equal(code, 0);
  assert.match(out, /DB-MARKER/);
  assert.doesNotMatch(out, /CODING-MARKER/);
});

test('plan in a monorepo covers all sides, or one with --side', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'monorepo'));
  writeFileSync(join(dir, 'specline/standards/frontend/coding.md'), 'FRONTEND-MARKER');
  writeFileSync(join(dir, 'specline/standards/backend/coding.md'), 'BACKEND-MARKER');

  const all = await runPlan('example-capability', dir);
  assert.equal(all.code, 0);
  assert.match(all.out, /BACKEND-MARKER/);
  assert.match(all.out, /FRONTEND-MARKER/);

  const { code, out } = await runPlan('example-capability', dir, { side: 'backend' });
  assert.equal(code, 0);
  assert.match(out, /BACKEND-MARKER/);
  assert.doesNotMatch(out, /FRONTEND-MARKER/);
});

test('plan rejects unknown standards, unknown sides, missing and invalid specs', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  assert.equal(await quiet(() => generatePlan('example-capability', dir, { standards: ['nope'] })), 1);
  assert.equal(await quiet(() => generatePlan('example-capability', dir, { side: 'mobile' })), 1); // no mobile standards
  assert.equal(await quiet(() => generatePlan('nope', dir)), 1);
  assert.equal(await quiet(() => generatePlan(undefined, dir)), 1);
  writeFileSync(join(dir, 'specline/specs/example-capability/spec.md'), '# Broken\n');
  assert.equal(await quiet(() => generatePlan('example-capability', dir)), 1);
});

test('plan refuses to run in a specs-only repo', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'specs'));
  assert.equal(await quiet(() => generatePlan('example-capability', dir)), 1);
});

test('plan writes the plan path: absolute for another repo, relative for this one', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  const other = await runPlan('example-capability', dir);
  const expected = posix(join(dir, 'specline/specs/example-capability/plan.md'));
  assert.ok(other.out.includes(`Write the plan to ${expected}. `));

  const cwd = process.cwd();
  try {
    process.chdir(dir);
    const here = await runPlan('example-capability', '.');
    assert.ok(here.out.includes('Write the plan to specline/specs/example-capability/plan.md. '));
  } finally {
    process.chdir(cwd);
  }
});

test('plan prompt lists scenario ids, the project tree and the citation rule', () => {
  const prompt = buildPrompt({
    capability: 'password-reset',
    spec: SPEC_WITH_TWO,
    standards: [{ name: 'backend/coding', text: 'Use package by feature.' }],
    scenarios: scenarioIds(SPEC_WITH_TWO, 'password-reset'),
    tree: 'src/',
    side: 'backend',
  });
  assert.match(prompt, /Use package by feature\./);
  assert.match(prompt, /Never deviate silently/);
  assert.match(prompt, /password-reset\/link-expiry\/expired-link-rejected/);
  assert.match(prompt, /specline: <id>/);
  assert.match(prompt, /<project-tree>/);
  assert.match(prompt, /## Scenario tests/);
  assert.match(prompt, /last step runs this repository's full test suite/);
});

// ---- verify ---------------------------------------------------------

test('compare reports covered, missing, not-here and orphaned scenarios', () => {
  const scenarios = scenarioIds(SPEC_WITH_TWO, 'password-reset');
  const citations = new Map([
    ['password-reset/link-expiry/expired-link-rejected', ['a.java']],
    ['password-reset/link-expiry/deleted-scenario', ['a.java']],
    ['other-cap/x/y', ['b.java']],
  ]);
  const result = compare(scenarios, citations, 'password-reset');
  assert.equal(result.covered.length, 1);
  assert.equal(result.missing.length, 1);
  assert.deepEqual(result.orphans, ['password-reset/link-expiry/deleted-scenario']);

  const excluded = new Set(['password-reset/link-expiry/fresh-link-accepted']);
  const withPlan = compare(scenarios, citations, 'password-reset', excluded);
  assert.equal(withPlan.missing.length, 0);
  assert.equal(withPlan.notHere.length, 1);
});

test('notInThisRepo reads only the plan section of that name', () => {
  const plan = `# Plan: x

## Steps

1. password-reset/a/b mentioned here is ignored

## Not in this repo

- password-reset/link-expiry/fresh-link-accepted

## Deviations

None
`;
  assert.deepEqual([...notInThisRepo(plan)], ['password-reset/link-expiry/fresh-link-accepted']);
});

test('verify checks this repo tests against the spec in the specs repo', async () => {
  const { code } = await twoRepos();
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 1);

  mkdirSync(join(code, 'src/test'), { recursive: true });
  const testFile = join(code, 'src/test/UniquenessTest.java');
  writeFileSync(testFile, '// specline: password-reset/link-expiry/expired-link-rejected\n');
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 1);

  writeFileSync(
    testFile,
    '// specline: password-reset/link-expiry/expired-link-rejected\n// specline: password-reset/link-expiry/fresh-link-accepted\n',
  );
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 0);
  assert.ok(findCitations(code).has('password-reset/link-expiry/expired-link-rejected'));

  writeFileSync(testFile, '// specline: password-reset/link-expiry/gone\n');
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 1);
});

test('verify reminds that it does not run the tests', async () => {
  const { code } = await twoRepos();
  const result = cli('verify', 'password-reset', code);
  assert.match(result.stdout, /specline does not run tests/);
});

test('verify skips scenarios the plan puts under "Not in this repo"', async () => {
  const { code } = await twoRepos();
  mkdirSync(join(code, 'src/test'), { recursive: true });
  writeFileSync(
    join(code, 'src/test/UniquenessTest.java'),
    '// specline: password-reset/link-expiry/expired-link-rejected\n',
  );
  mkdirSync(join(code, 'specline/specs/password-reset'), { recursive: true });
  writeFileSync(
    join(code, 'specline/specs/password-reset/plan.md'),
    '# Plan: password-reset\n\n## Not in this repo\n\n- password-reset/link-expiry/fresh-link-accepted\n',
  );
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 0);
});

test('verify ignores citations inside node_modules and refuses a specs-only repo', async () => {
  const dir = tmp();
  mkdirSync(join(dir, 'node_modules/x'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/x/a.js'), '// specline: cap/req/scn\n');
  assert.equal(findCitations(dir).size, 0);

  const specs = tmp();
  await quiet(() => init(specs, 'specs'));
  assert.equal(await quiet(() => verifySpec('example-capability', specs)), 1);
});

// ---- skills -----------------------------------------------------

test('init installs the skills for the setup, never overwrites them, and can opt out', async () => {
  const code = tmp();
  await quiet(() => init(code, 'backend'));
  for (const name of ['specline-new', 'specline-plan', 'specline-verify']) {
    assert.ok(existsSync(join(code, '.claude/skills', name, 'SKILL.md')), name);
  }

  const specsRepo = tmp();
  await quiet(() => init(specsRepo, 'specs'));
  assert.ok(existsSync(join(specsRepo, '.claude/skills/specline-new/SKILL.md')));
  assert.ok(!existsSync(join(specsRepo, '.claude/skills/specline-plan')));
  assert.ok(!existsSync(join(specsRepo, '.claude/skills/specline-verify')));

  const skillFile = join(code, '.claude/skills/specline-new/SKILL.md');
  writeFileSync(skillFile, 'mine');
  await quiet(() => init(code, 'backend'));
  assert.equal(read(code, '.claude/skills/specline-new/SKILL.md'), 'mine');

  const bare = tmp();
  await quiet(() => init(bare, 'backend', { skills: false }));
  assert.ok(!existsSync(join(bare, '.claude')));
});

// ---- plan.md written by plan ----------------------------------------

test('plan writes the prompt into plan.md, marked so it can be told from a real plan', async () => {
  const { code } = await twoRepos('password-reset');
  assert.equal(await quiet(() => generatePlan('password-reset', code)), 0);
  const plan = read(code, 'specline/specs/password-reset/plan.md');
  assert.ok(isPromptStub(plan));
  assert.match(plan, /replace all of its contents with the plan/);
  assert.match(plan, /<spec capability="password-reset">/);
});

test('plan regenerates a prompt stub but never overwrites a written plan without --force', async () => {
  const { code } = await twoRepos('password-reset');
  const planFile = join(code, 'specline/specs/password-reset/plan.md');
  assert.equal(await quiet(() => generatePlan('password-reset', code)), 0);
  assert.equal(await quiet(() => generatePlan('password-reset', code)), 0);

  writeFileSync(planFile, '# Plan: password-reset\n\nReal work.\n');
  assert.equal(await quiet(() => generatePlan('password-reset', code)), 1);
  assert.equal(read(code, 'specline/specs/password-reset/plan.md'), '# Plan: password-reset\n\nReal work.\n');

  assert.equal(await quiet(() => generatePlan('password-reset', code, { force: true })), 0);
  assert.ok(isPromptStub(read(code, 'specline/specs/password-reset/plan.md')));
});

test('a plan.md that is still the prompt is warned about by check and ignored by verify', async () => {
  const { code } = await twoRepos('password-reset');
  await quiet(() => generatePlan('password-reset', code));
  const logs = [];
  const log = console.log;
  console.log = (line = '') => logs.push(String(line));
  try {
    await check(code);
  } finally {
    console.log = log;
  }
  assert.ok(logs.some((l) => /still holds the planning prompt/.test(l)));
  assert.equal(await quiet(() => verifySpec('password-reset', code)), 1);
});

// ---- cli and gap-aware plans ---------------------------------------------

const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), ...args], { encoding: 'utf8' });

test('cli: --help works per command, unknown flags fail, retired names are rejected', async () => {
  assert.match(cli('check', '--help').stdout, /Usage: specline check/);
  const typo = cli('plan', 'x', '--forse');
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /Unknown option: --forse/);
  assert.equal(cli('plan', 'x', '--side').status, 1);
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  assert.equal(cli('plan', 'example-capability', dir).status, 0);
  assert.equal(cli('plan', 'example-capability', dir, '--force').status, 0);
  assert.equal(cli('verify', 'example-capability', dir).status, 1);
  assert.equal(cli('generate-plan', 'example-capability', dir).status, 1);
  assert.equal(cli('verify-spec', 'example-capability', dir).status, 1);
});

test('plan prompt reports existing tests so a re-plan covers only the gaps', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  const fresh = await runPlan('example-capability', dir);
  assert.doesNotMatch(fresh.out, /test-status/);

  writeFileSync(join(dir, 'ThingTest.java'), '// specline: example-capability/works/happy');
  const again = await runPlan('example-capability', dir);
  assert.match(again.out, /example-capability\/works\/happy: tested in ThingTest\.java/);
  assert.match(again.out, /Do not re-plan work that exists/);
});

test('any folder under standards/ is a side', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  mkdirSync(join(dir, 'specline/standards/mobile'), { recursive: true });
  writeFileSync(join(dir, 'specline/standards/mobile/coding.md'), 'MOBILE-MARKER');
  const { code, out } = await runPlan('example-capability', dir, { side: 'mobile' });
  assert.equal(code, 0);
  assert.match(out, /MOBILE-MARKER/);
  assert.doesNotMatch(out, /the backend side/);
});

test('the example spec in templates is valid, has no leftovers, and matches the docs', () => {
  const example = readFileSync(new URL('../templates/specs/example.md', import.meta.url), 'utf8');
  assert.deepEqual(validateSpec(example), []);
  assert.ok(readFileSync(new URL('../docs/spec-format.md', import.meta.url), 'utf8').includes(example.trim()));
});

test('init does not copy the spec templates into the project', async () => {
  const dir = tmp();
  realInit(dir, 'monorepo');
  assert.ok(!existsSync(join(dir, 'specline/specs')));
});
