import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { init as realInit } from '../src/init.js';
import { check, validateSpec } from '../src/check.js';
import { loadProject } from '../src/project.js';
import { lastChanged } from '../src/modified.js';
import { scenarioIds } from '../src/scenarios.js';
import { compare, findCitations, notInThisRepo } from '../src/citations.js';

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

/** Runs fn quietly and captures what it prints with console.log. */
const capture = async (fn) => {
  const lines = [];
  const log = console.log;
  const error = console.error;
  console.log = (...a) => lines.push(a.join(' '));
  console.error = () => {};
  try {
    const code = await fn();
    return { code, out: lines.join('\n') };
  } finally {
    console.log = log;
    console.error = error;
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

test('monorepo setup scaffolds backend, frontend and shared rules, but no spec', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'monorepo'));
  for (const f of ['backend/coding.md', 'backend/database.md', 'backend/testing.md', 'frontend/coding.md', 'shared.md']) {
    assert.ok(existsSync(join(dir, 'specline/standards', f)), f);
  }
  assert.ok(!existsSync(join(dir, 'specline/config.json')));
  assert.equal(await quiet(() => check(dir)), 0);
});

test('backend and frontend setups scaffold one folder of standards and need no config', async () => {
  const backend = tmp();
  await quiet(() => init(backend, 'backend'));
  assert.ok(existsSync(join(backend, 'specline/standards/backend/database.md')));
  assert.ok(!existsSync(join(backend, 'specline/standards/frontend')));
  assert.ok(!existsSync(join(backend, 'specline/standards/shared.md')));
  assert.ok(!existsSync(join(backend, 'specline/config.json')));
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
  assert.deepEqual(JSON.parse(read(code, 'specline/config.json')), { specs: specsRepo });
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
  writeFileSync(join(code, 'specline/config.json'), '{"specs":3}');
  assert.match(loadProject(code).error, /specs/);
});

// ---- check / validateSpec ------------------------------------------------

test('check passes on a code repo pointing at a valid specs repo', async () => {
  const { code } = await twoRepos();
  assert.equal(await quiet(() => check(code)), 0);
});

test('check only warns that there are no specs yet, with or without an empty specs folder', async () => {
  const dir = tmp();
  await quiet(() => realInit(dir, 'backend'));
  assert.equal(await quiet(() => check(dir)), 0);
  rmSync(join(dir, 'specline/specs'), { recursive: true, force: true }); // as after a git clone
  assert.equal(await quiet(() => check(dir)), 0);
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

// ---- scenarios -----------------------------------------------------------

test('scenario ids are derived from capability, requirement and scenario headings', () => {
  assert.deepEqual(
    scenarioIds(SPEC_WITH_TWO, 'password-reset').map((s) => s.id),
    [
      'password-reset/link-expiry/expired-link-rejected',
      'password-reset/link-expiry/fresh-link-accepted',
    ],
  );
});

// ---- citations -----------------------------------------------------------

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

/** A code repo pointing at the specs repo, with a plan written for password-reset. */
const plannedRepo = async (planText = '# Plan: password-reset\n') => {
  const { code } = await twoRepos();
  mkdirSync(join(code, 'specline/specs/password-reset'), { recursive: true });
  writeFileSync(join(code, 'specline/specs/password-reset/plan.md'), planText);
  return code;
};

test('check does not look for tests until a plan is written', async () => {
  const { code } = await twoRepos();
  assert.equal(await quiet(() => check(code)), 0);
});

test('check requires a test for every scenario once the plan exists', async () => {
  const code = await plannedRepo();
  assert.equal(await quiet(() => check(code)), 1);

  mkdirSync(join(code, 'src/test'), { recursive: true });
  const testFile = join(code, 'src/test/ResetTest.java');
  writeFileSync(testFile, '// specline: password-reset/link-expiry/expired-link-rejected\n');
  assert.equal(await quiet(() => check(code)), 1);

  writeFileSync(
    testFile,
    '// specline: password-reset/link-expiry/expired-link-rejected\n// specline: password-reset/link-expiry/fresh-link-accepted\n',
  );
  assert.equal(await quiet(() => check(code)), 0);
  assert.ok(findCitations(code).has('password-reset/link-expiry/expired-link-rejected'));
});

test('check fails on a citation of a scenario that is not in the spec', async () => {
  const code = await plannedRepo();
  writeFileSync(
    join(code, 'ResetTest.java'),
    '// specline: password-reset/link-expiry/expired-link-rejected\n// specline: password-reset/link-expiry/fresh-link-accepted\n// specline: password-reset/link-expiry/gone\n',
  );
  assert.equal(await quiet(() => check(code)), 1);
});

test('check skips scenarios the plan puts under "Not in this repo"', async () => {
  const code = await plannedRepo(
    '# Plan: password-reset\n\n## Not in this repo\n\n- password-reset/link-expiry/fresh-link-accepted\n',
  );
  writeFileSync(join(code, 'ResetTest.java'), '// specline: password-reset/link-expiry/expired-link-rejected\n');
  assert.equal(await quiet(() => check(code)), 0);
});

test('check says it does not run the tests, only when it looked for them', async () => {
  const withPlan = await plannedRepo();
  assert.match(cli('check', withPlan).stdout, /specline does not run tests/);
  const { code } = await twoRepos();
  assert.doesNotMatch(cli('check', code).stdout, /does not run tests/);
});

test('check ignores citations in node_modules and does not look for tests in a specs-only repo', async () => {
  const dir = tmp();
  mkdirSync(join(dir, 'node_modules/x'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/x/a.js'), '// specline: cap/req/scn\n');
  assert.equal(findCitations(dir).size, 0);

  const specs = tmp();
  await quiet(() => init(specs, 'specs'));
  mkdirSync(join(specs, 'specline/specs/example-capability'), { recursive: true });
  writeFileSync(join(specs, 'specline/specs/example-capability/spec.md'), VALID);
  assert.equal(await quiet(() => check(specs)), 0);
});

test('check skips the test check for a spec that has errors', async () => {
  const code = await plannedRepo();
  const specsPath = loadProject(code).specsDir;
  writeFileSync(join(specsPath, 'password-reset/spec.md'), '# Broken\n');
  const out = cli('check', code).stdout;
  assert.match(out, /ERROR/);
  assert.doesNotMatch(out, /has no test/);
});

// ---- skills -----------------------------------------------------

test('init installs the skills for the setup, never overwrites them, and can opt out', async () => {
  const code = tmp();
  await quiet(() => init(code, 'backend'));
  for (const dir of ['.claude/skills', '.agents/skills']) {
    for (const name of ['specline-new', 'specline-plan', 'specline-verify']) {
      assert.ok(existsSync(join(code, dir, name, 'SKILL.md')), `${dir}/${name}`);
    }
  }

  const specsRepo = tmp();
  await quiet(() => init(specsRepo, 'specs'));
  for (const dir of ['.claude/skills', '.agents/skills']) {
    assert.ok(existsSync(join(specsRepo, dir, 'specline-new/SKILL.md')), dir);
    assert.ok(!existsSync(join(specsRepo, dir, 'specline-plan')), dir);
    assert.ok(!existsSync(join(specsRepo, dir, 'specline-verify')), dir);
  }

  const skillFile = join(code, '.claude/skills/specline-new/SKILL.md');
  writeFileSync(skillFile, 'mine');
  await quiet(() => init(code, 'backend'));
  assert.equal(read(code, '.claude/skills/specline-new/SKILL.md'), 'mine');
  const shipped = readFileSync(fileURLToPath(new URL('../skills/specline-new/SKILL.md', import.meta.url)), 'utf8');
  assert.equal(read(code, '.agents/skills/specline-new/SKILL.md'), shipped); // same skill in both folders

  const bare = tmp();
  await quiet(() => init(bare, 'backend', { skills: false }));
  assert.ok(!existsSync(join(bare, '.claude')));
  assert.ok(!existsSync(join(bare, '.agents')));
});

// ---- cli -----------------------------------------------------------------

const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), ...args], { encoding: 'utf8' });

test('cli: --help works per command, unknown flags and retired commands fail', async () => {
  assert.match(cli('check', '--help').stdout, /Usage: specline check/);
  const typo = cli('init', '--nope');
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /Unknown option: --nope/);
  assert.equal(cli('init', '--setup').status, 1);
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  assert.equal(cli('check', dir).status, 0);
  for (const retired of ['new', 'plan', 'verify']) assert.equal(cli(retired, 'example-capability', dir).status, 1, retired);
});

test('init creates an empty specs folder, except when the specs live in another repo', async () => {
  for (const setup of ['monorepo', 'backend', 'specs']) {
    const dir = tmp();
    await quiet(() => realInit(dir, setup));
    assert.ok(existsSync(join(dir, 'specline/specs')), setup);
    assert.deepEqual(readdirSync(join(dir, 'specline/specs')), [], setup);
  }
  const { code } = await twoRepos();
  assert.ok(!existsSync(join(code, 'specline/specs')));
});

// ---- stale plan ----------------------------------------------------------

test('check warns when the spec changed after the plan, and the warning does not fail it', async () => {
  const code = await plannedRepo();
  mkdirSync(join(code, 'src/test'), { recursive: true });
  writeFileSync(
    join(code, 'src/test/ResetTest.java'),
    '// specline: password-reset/link-expiry/expired-link-rejected\n// specline: password-reset/link-expiry/fresh-link-accepted\n',
  );
  const plan = join(code, 'specline/specs/password-reset/plan.md');
  const spec = join(loadProject(code).specsDir, 'password-reset/spec.md');
  const now = Date.now() / 1000;

  utimesSync(spec, now - 100, now - 100);
  utimesSync(plan, now, now);
  let result = await capture(() => check(code));
  assert.equal(result.code, 0);
  assert.doesNotMatch(result.out, /plan may be stale/);

  utimesSync(spec, now + 100, now + 100);
  result = await capture(() => check(code));
  assert.equal(result.code, 0);
  assert.match(result.out, /spec\.md changed after plan\.md was written/);
});

test('a committed file is dated by its commit, not by its modified time', () => {
  const dir = tmp();
  const file = join(dir, 'a.md');
  writeFileSync(file, 'one');
  const run = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: '2020-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2020-01-01T00:00:00Z' } });
  if (run('init').status !== 0) return; // git is not installed
  run('add', 'a.md');
  run('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-m', 'one');
  assert.equal(lastChanged(file), Date.UTC(2020, 0, 1));
  writeFileSync(file, 'two'); // local change: dated by its modified time
  assert.ok(lastChanged(file) > Date.UTC(2021, 0, 1));
});

// ---- weak tests and json -------------------------------------------------

/** A planned repo whose one test file has the given body, citing both scenarios. */
const repoWithTest = async (body) => {
  const code = await plannedRepo();
  mkdirSync(join(code, 'src/test'), { recursive: true });
  writeFileSync(join(code, 'src/test/ResetTest.java'), body);
  return code;
};

const BOTH = '// specline: password-reset/link-expiry/expired-link-rejected\n// specline: password-reset/link-expiry/fresh-link-accepted\n';

test('check warns about a cited test with no assertion near the citation, without failing', async () => {
  const code = await repoWithTest(`${BOTH}@Test void both() {}\n`);
  const result = await capture(() => check(code));
  assert.equal(result.code, 0);
  assert.match(result.out, /expired-link-rejected is cited in .*but no assertion was found/);
  assert.match(result.out, /fresh-link-accepted is cited in .*but no assertion was found/);
});

test('check accepts a test that asserts, and one test citing two scenarios', async () => {
  const code = await repoWithTest(`${BOTH}@Test void both() { assertEquals(1, 1); }\n`);
  assert.doesNotMatch((await capture(() => check(code))).out, /no assertion/);
});

test('an assertion belonging to the next test does not rescue an empty one', () => {
  const dir = tmp();
  const body = '// specline: a-b/c-d/e-f\nvoid empty() {}\n\n\n\n\n\n// specline: a-b/c-d/g-h\nvoid real() { assertTrue(true); }\n';
  writeFileSync(join(dir, 'T.java'), body);
  const weak = new Set();
  findCitations(dir, weak);
  assert.deepEqual([...weak], ['a-b/c-d/e-f']);
});

test('check --json prints the result as JSON, and errors as JSON too', async () => {
  const code = await repoWithTest('// specline: password-reset/link-expiry/expired-link-rejected\n@Test void a() { assertTrue(true); }\n');
  const result = await capture(() => check(code, { json: true }));
  assert.equal(result.code, 1);
  const data = JSON.parse(result.out);
  assert.equal(data.errors, 1);
  assert.equal(data.capabilities, 2); // password-reset and the example capability
  assert.deepEqual(data.scenarios.map((s) => s.status).sort(), ['missing', 'ok']);
  const error = data.issues.find((i) => i.level === 'error');
  assert.match(error.message, /Fresh link accepted/);

  const none = await capture(() => check(tmp(), { json: true }));
  assert.equal(none.code, 1);
  assert.match(JSON.parse(none.out).error, /specline init/);
});

test('cli: check --json writes only JSON to stdout', async () => {
  const dir = tmp();
  await quiet(() => init(dir, 'backend'));
  const run = cli('check', dir, '--json');
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).errors, 0);
});
