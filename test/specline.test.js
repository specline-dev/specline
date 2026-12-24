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
import { readResults } from '../src/results.js';
import { scenarioIds } from '../src/scenarios.js';
import { compare, findCitations } from '../src/citations.js';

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
    // A code repo must cite every scenario, so the example is already covered.
    if (setup !== 'specs') writeFileSync(join(dir, 'ExampleTest.java'), '// spec: example-capability/works/happy\n');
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
const CITES_BOTH =
  '// spec: password-reset/link-expiry/expired-link-rejected\n// spec: password-reset/link-expiry/fresh-link-accepted\n';

const twoRepos = async (capability = 'password-reset', spec = SPEC_WITH_TWO) => {
  const specsRepo = tmp();
  const code = tmp();
  await quiet(() => realInit(specsRepo, 'specs'));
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

test('check passes on a code repo pointing at a valid specs repo once every scenario is cited', async () => {
  const { code } = await twoRepos();
  assert.equal(await quiet(() => check(code)), 1);
  writeFileSync(join(code, 'ResetTest.java'), CITES_BOTH);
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

test('compare reports covered, missing and orphaned scenarios', () => {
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
});

/** A code repo pointing at the specs repo. */
const codeRepo = async () => (await twoRepos()).code;

/** A specs repo that lists a backend and a frontend repo, each pointing back at it. */
const threeRepos = async () => {
  const { specsRepo, code: backend } = await twoRepos();
  const frontend = tmp();
  await quiet(() => realInit(frontend, 'frontend', { specs: specsRepo }));
  const file = join(specsRepo, 'specline/config.json');
  writeFileSync(file, JSON.stringify({ role: 'specs', repos: [backend, frontend] }));
  return { specsRepo, backend, frontend };
};

test('check requires a test for every scenario, with no plan needed', async () => {
  const code = await codeRepo();
  assert.equal(await quiet(() => check(code)), 1);

  mkdirSync(join(code, 'src/test'), { recursive: true });
  const testFile = join(code, 'src/test/ResetTest.java');
  writeFileSync(testFile, '// spec: password-reset/link-expiry/expired-link-rejected\n');
  assert.equal(await quiet(() => check(code)), 1);

  writeFileSync(
    testFile,
    '// spec: password-reset/link-expiry/expired-link-rejected\n// spec: password-reset/link-expiry/fresh-link-accepted\n',
  );
  assert.equal(await quiet(() => check(code)), 0);
  assert.ok(findCitations(code).has('password-reset/link-expiry/expired-link-rejected'));
});

test('check fails on a citation of a scenario that is not in the spec', async () => {
  const code = await codeRepo();
  writeFileSync(
    join(code, 'ResetTest.java'),
    '// spec: password-reset/link-expiry/expired-link-rejected\n// spec: password-reset/link-expiry/fresh-link-accepted\n// spec: password-reset/link-expiry/gone\n',
  );
  assert.equal(await quiet(() => check(code)), 1);
});

test('check counts citations from every repo the specs repo lists', async () => {
  const { specsRepo, backend, frontend } = await threeRepos();
  writeFileSync(join(backend, 'ResetTest.java'), '// spec: password-reset/link-expiry/expired-link-rejected\n');
  for (const dir of [backend, frontend, specsRepo]) assert.equal(await quiet(() => check(dir)), 1, dir);
  writeFileSync(join(frontend, 'reset.test.ts'), '// spec: password-reset/link-expiry/fresh-link-accepted\n');
  for (const dir of [backend, frontend, specsRepo]) assert.equal(await quiet(() => check(dir)), 0, dir);
  const out = (await capture(() => check(backend))).out;
  assert.match(out, /cited .*\(.*ResetTest\.java/);
  assert.match(out, /cited .*\(.*reset\.test\.ts/);
});

test('check only warns about uncited scenarios while a listed repo is missing', async () => {
  const { specsRepo, backend, frontend } = await threeRepos();
  writeFileSync(join(backend, 'ResetTest.java'), '// spec: password-reset/link-expiry/expired-link-rejected\n');
  rmSync(frontend, { recursive: true, force: true });
  const result = await capture(() => check(backend));
  assert.equal(result.code, 0);
  assert.match(result.out, /repo not found/);
  assert.match(result.out, /warn .*has no source citation/);
  assert.equal(await quiet(() => check(specsRepo)), 0);
});

test('a bad "repos" list is rejected', async () => {
  const { specsRepo, backend } = await threeRepos();
  writeFileSync(join(specsRepo, 'specline/config.json'), '{"role":"specs","repos":"x"}');
  assert.match(loadProject(backend).error, /"repos" must be a list/);
  assert.match(loadProject(specsRepo).error, /"repos" must be a list/);
});

/** threeRepos, with "testedIn" added to the specs repo config. */
const withTestedIn = async (testedIn) => {
  const repos = await threeRepos();
  const config = { role: 'specs', repos: [repos.backend, repos.frontend], testedIn: testedIn(repos) };
  writeFileSync(join(repos.specsRepo, 'specline/config.json'), JSON.stringify(config));
  return repos;
};

test('testedIn requires a citation in every repo it names for a scenario', async () => {
  const { specsRepo, backend, frontend } = await withTestedIn(({ backend, frontend }) => ({ [EXPIRED]: [backend, frontend] }));
  writeFileSync(join(backend, 'ResetTest.java'), CITES_BOTH);
  for (const dir of [backend, frontend, specsRepo]) {
    const result = await capture(() => check(dir));
    assert.equal(result.code, 1, dir);
    assert.match(result.out, /must be tested in: /);
    assert.match(result.out, /ERROR .*"Expired link rejected" is not tested in ".*": cite it in a test there/);
    assert.doesNotMatch(result.out, /"Fresh link accepted" is not tested in/); // not listed: any repo will do
  }
  writeFileSync(join(frontend, 'reset.test.ts'), `// spec: ${EXPIRED}\n`);
  for (const dir of [backend, frontend, specsRepo]) assert.equal(await quiet(() => check(dir)), 0, dir);
});

test('testedIn only warns when a repo it names is not on disk', async () => {
  const { backend, frontend } = await withTestedIn(({ backend, frontend }) => ({ [EXPIRED]: [backend, frontend] }));
  writeFileSync(join(backend, 'ResetTest.java'), CITES_BOTH);
  rmSync(frontend, { recursive: true, force: true });
  const result = await capture(() => check(backend));
  assert.equal(result.code, 0);
  assert.match(result.out, /warn .*"Expired link rejected" must be tested in ".*", which is not on disk; coverage is partial/);
});

test('testedIn naming a scenario that is not in the specs is an error', async () => {
  const { backend } = await withTestedIn(({ backend }) => ({ 'password-reset/link-expiry/gone': [backend] }));
  writeFileSync(join(backend, 'ResetTest.java'), CITES_BOTH);
  const result = await capture(() => check(backend));
  assert.equal(result.code, 1);
  assert.match(result.out, /testedIn refers to a scenario that is not in the specs: password-reset\/link-expiry\/gone/);
});

test('a bad "testedIn" is rejected', async () => {
  const cases = [
    [() => [EXPIRED], /"testedIn" must map scenario ids/],
    [({ backend }) => ({ 'Not An Id': [backend] }), /"testedIn" has an invalid scenario id: Not An Id/],
    [() => ({ [EXPIRED]: [] }), /testedIn\[".*"\] must be a non-empty list/],
    [({ backend }) => ({ [EXPIRED]: [backend, backend] }), /lists a repo more than once/],
    [({ backend }) => ({ [EXPIRED]: [join(backend, '..', 'elsewhere')] }), /names a repo that is not listed in "repos"; add it there/],
  ];
  for (const [testedIn, message] of cases) {
    const { specsRepo, backend } = await withTestedIn(testedIn);
    assert.match(loadProject(backend).error, message);
    assert.match(loadProject(specsRepo).error, message);
  }
});

test('check says it does not run the tests, only when it looked for them', async () => {
  const withSpec = await codeRepo();
  assert.match(cli('check', withSpec).stdout, /specline does not run tests/);
  assert.match(cli('check', withSpec).stdout, /reference completeness: \d+ of \d+ scenarios cited/);
  const empty = tmp();
  await quiet(() => realInit(empty, 'backend'));
  assert.doesNotMatch(cli('check', empty).stdout, /does not run tests/);
});

test('check ignores citations in node_modules and does not look for tests in a specs-only repo', async () => {
  const dir = tmp();
  mkdirSync(join(dir, 'node_modules/x'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/x/a.js'), '// spec: cap/req/scn\n');
  assert.equal(findCitations(dir).size, 0);

  const specs = tmp();
  await quiet(() => init(specs, 'specs'));
  mkdirSync(join(specs, 'specline/specs/example-capability'), { recursive: true });
  writeFileSync(join(specs, 'specline/specs/example-capability/spec.md'), VALID);
  assert.equal(await quiet(() => check(specs)), 0);
});

test('deleting the plan does not turn the citation check off', async () => {
  const code = await codeRepo();
  mkdirSync(join(code, 'specline/specs/password-reset'), { recursive: true });
  const plan = join(code, 'specline/specs/password-reset/plan.md');
  writeFileSync(plan, '# Plan: password-reset\n');
  assert.equal(await quiet(() => check(code)), 1);
  rmSync(plan);
  assert.equal(await quiet(() => check(code)), 1);
});

test('check skips the test check for a spec that has errors', async () => {
  const code = await codeRepo();
  const specsPath = loadProject(code).specsDir;
  writeFileSync(join(specsPath, 'password-reset/spec.md'), '# Broken\n');
  const out = cli('check', code).stdout;
  assert.match(out, /ERROR/);
  assert.doesNotMatch(out, /has no test/);
});

// ---- skills -----------------------------------------------------

test('init installs the skills for the setup, replaces them on every run, and can opt out', async () => {
  const code = tmp();
  await quiet(() => init(code, 'backend'));
  for (const dir of ['.claude/skills', '.agents/skills']) {
    for (const name of ['specline-new', 'specline-plan', 'specline-implement', 'specline-verify']) {
      assert.ok(existsSync(join(code, dir, name, 'SKILL.md')), `${dir}/${name}`);
    }
  }

  const specsRepo = tmp();
  await quiet(() => init(specsRepo, 'specs'));
  for (const dir of ['.claude/skills', '.agents/skills']) {
    assert.ok(existsSync(join(specsRepo, dir, 'specline-new/SKILL.md')), dir);
    assert.ok(!existsSync(join(specsRepo, dir, 'specline-plan')), dir);
    assert.ok(!existsSync(join(specsRepo, dir, 'specline-implement')), dir);
    assert.ok(!existsSync(join(specsRepo, dir, 'specline-verify')), dir);
  }

  const skillFile = join(code, '.claude/skills/specline-new/SKILL.md');
  writeFileSync(skillFile, 'mine');
  const standard = join(code, 'specline/standards/backend/coding.md');
  writeFileSync(standard, 'my standards');
  await quiet(() => init(code, 'backend'));
  const shipped = readFileSync(fileURLToPath(new URL('../skills/specline-new/SKILL.md', import.meta.url)), 'utf8');
  assert.equal(read(code, '.claude/skills/specline-new/SKILL.md'), shipped); // an outdated skill is replaced
  assert.equal(read(code, '.agents/skills/specline-new/SKILL.md'), shipped); // same skill in both folders
  assert.equal(readFileSync(standard, 'utf8'), 'my standards'); // standards are never overwritten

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
  const code = await codeRepo();
  mkdirSync(join(code, 'specline/specs/password-reset'), { recursive: true });
  writeFileSync(join(code, 'specline/specs/password-reset/plan.md'), '# Plan: password-reset\n');
  writeFileSync(join(code, 'ResetTest.java'), CITES_BOTH);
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

test('a citation is "spec: <id>" at the start of a word', () => {
  const dir = tmp();
  const id = 'password-reset/link-expiry/expired-link-rejected';
  writeFileSync(join(dir, 'A.java'), `// spec: ${id}\n`);
  writeFileSync(join(dir, 'B.java'), `// inspec: ${id}\n`);
  writeFileSync(join(dir, 'D.java'), `@DisplayName("spec:${id}")\n`);
  assert.deepEqual(findCitations(dir).get(id), ['A.java', 'D.java']);
});

// ---- assertion warning and test results -------------------------------------

const EXPIRED = 'password-reset/link-expiry/expired-link-rejected';
const FRESH = 'password-reset/link-expiry/fresh-link-accepted';

test('check warns about a citation with no assertion after it, but not when one follows', async () => {
  const code = await codeRepo();
  const file = join(code, 'ResetTest.java');
  writeFileSync(file, `// spec: ${EXPIRED}\n// spec: ${FRESH}\n`);
  const bare = await capture(() => check(code));
  assert.equal(bare.code, 0);
  assert.match(bare.out, /warn .*no assertion follows the citation/);

  writeFileSync(file, `// spec: ${EXPIRED}\n@Test void a() { assertThrows(X.class, () -> y()); }\n// spec: ${FRESH}\n@Test void b() { expect(z).toBe(1); }\n`);
  assert.doesNotMatch((await capture(() => check(code))).out, /no assertion follows/);
});

/** JUnit XML with one test case per [name, outcome] pair. */
const junit = (cases) =>
  `<testsuite>${cases
    .map(([name, outcome]) => `<testcase name="${name}" classname="ResetTest">${{ pass: '', fail: '<failure message="x"/>', skip: '<skipped/>' }[outcome]}</testcase>`)
    .join('')}</testsuite>`;

test('check --results reads JUnit XML: failing is an error, skipped or unnamed is a warning', async () => {
  const code = await codeRepo();
  writeFileSync(join(code, 'ResetTest.java'), `// spec: ${EXPIRED}\n// spec: ${FRESH}\n`);
  const report = join(tmp(), 'reports');
  mkdirSync(report);
  const run = (cases) => {
    writeFileSync(join(report, 'TEST-ResetTest.xml'), junit(cases));
    return capture(() => check(code, { results: report }));
  };

  const ok = await run([[`spec: ${EXPIRED}`, 'pass'], [`spec: ${FRESH}`, 'pass']]);
  assert.equal(ok.code, 0);
  assert.match(ok.out, /2 passing in the results/);
  assert.match(ok.out, /cited .*expired-link-rejected.*passing/);

  const failing = await run([[`spec: ${EXPIRED}`, 'fail'], [`spec: ${FRESH}`, 'pass']]);
  assert.equal(failing.code, 1);
  assert.match(failing.out, /ERROR .*failing test in the results/);

  const partial = await run([[`spec: ${EXPIRED}`, 'skip'], ['unrelated test', 'pass']]);
  assert.equal(partial.code, 0);
  assert.match(partial.out, /warn .*only skipped tests/);
  assert.match(partial.out, /warn .*no test in the results names it/);

  // one parameterized test naming both scenarios, with XML-escaped quotes
  const both = await run([[`spec: ${EXPIRED} &amp; spec: ${FRESH} &quot;x&quot;`, 'pass']]);
  assert.match(both.out, /2 passing in the results/);
});

test('check --results fails clearly when there are no reports', async () => {
  const code = await codeRepo();
  assert.equal(await quiet(() => check(code, { results: join(code, 'missing') })), 1);
  const empty = tmp();
  writeFileSync(join(empty, 'a.xml'), '<nothing/>');
  assert.equal(await quiet(() => check(code, { results: empty })), 1);
  assert.equal(cli('check', code, '--results', join(code, 'missing')).status, 1);
});

// ---- stale tests ---------------------------------------------------------

const RESET_SPEC = `# Password Reset

## Purpose
Regain access.

### Requirement: Link expiry
The system SHALL reject a link older than 30 minutes.

#### Scenario: Expired link rejected
- **WHEN** the user submits a link issued 31 minutes ago
- **THEN** the password is not changed
- **AND** the user is told why

### Requirement: Single use
The system SHALL accept a link once.

#### Scenario: Reused link rejected
- **WHEN** the user submits a used link
- **THEN** the password is not changed
`;

/** A git repo with RESET_SPEC and one test file per scenario, committed in 2020. Returns null if git is missing. */
const datedRepo = async () => {
  const dir = tmp();
  const git = (year, ...args) => {
    const date = `${year}-01-01T00:00:00Z`;
    return spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
  };
  if (git(2020, 'init').status !== 0) return null;
  const write = (file, text) => writeFileSync(join(dir, file), text);
  const commit = (year) => {
    git(year, 'add', '-A');
    const done = git(year, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-m', 'change');
    assert.equal(done.status, 0, done.stderr);
  };
  await quiet(() => realInit(dir, 'monorepo', { skills: false }));
  mkdirSync(join(dir, 'specline/specs/password-reset'), { recursive: true });
  const spec = 'specline/specs/password-reset/spec.md';
  write(spec, RESET_SPEC);
  write('expiry.test.js', "test('spec: password-reset/link-expiry/expired-link-rejected', () => assert(1));\n");
  write('reuse.test.js', "test('spec: password-reset/single-use/reused-link-rejected', () => assert(1));\n");
  commit(2020);
  return { dir, spec, write, commit };
};
const STALE = /changed after .* last changed/g;
const staleCount = (out) => (out.match(STALE) ?? []).length;

test('check warns only about the scenario that changed after its test, until the test changes', async () => {
  const repo = await datedRepo();
  if (!repo) return;
  const { dir, spec, write, commit } = repo;
  assert.equal(staleCount((await capture(() => check(dir))).out), 0);

  write(spec, RESET_SPEC.replace('31 minutes', '11 minutes'));
  commit(2021);
  const { code, out } = await capture(() => check(dir));
  assert.equal(code, 0);
  assert.equal(staleCount(out), 1);
  assert.match(out, /"Expired link rejected" changed after expiry\.test\.js last changed/);

  write('expiry.test.js', "test('spec: password-reset/link-expiry/expired-link-rejected', () => assert(2));\n");
  commit(2022);
  assert.equal(staleCount((await capture(() => check(dir))).out), 0);
});

test('a changed requirement or a removed step makes the test stale, a new scenario or reformatting does not', async () => {
  const cases = [
    [(s) => s.replace('30 minutes', '10 minutes'), 1],
    [(s) => s.replace('- **AND** the user is told why\n', ''), 1],
    [(s) => s.replace('### Requirement: Single use', '#### Scenario: Fresh link accepted\n- **WHEN** a fresh link is used\n- **THEN** it works\n\n### Requirement: Single use'), 0],
    [(s) => s.replaceAll('**', '').replaceAll('\n- ', '\n\n-  ').replaceAll('\n', '\r\n'), 0],
    [(s) => s.replace('Regain access.', 'Get back in.'), 0],
  ];
  for (const [edit, expected] of cases) {
    const repo = await datedRepo();
    if (!repo) return;
    repo.write(repo.spec, edit(RESET_SPEC));
    // not committed: a local edit counts too
    assert.equal(staleCount((await capture(() => check(repo.dir))).out), expected, edit.toString());
  }
});

test('a spec and test changed in the same commit are not stale', async () => {
  const repo = await datedRepo();
  if (!repo) return;
  repo.write(repo.spec, RESET_SPEC.replace('31 minutes', '11 minutes'));
  repo.write('expiry.test.js', "test('spec: password-reset/link-expiry/expired-link-rejected', () => assert(2));\n");
  repo.commit(2021);
  assert.equal(staleCount((await capture(() => check(repo.dir))).out), 0);
});

test('check fails on a citation of a capability that has no spec, even when no spec is left', async () => {
  const dir = tmp();
  await quiet(() => init(dir));
  writeFileSync(join(dir, 'OldTest.java'), '// spec: old-login/lockout/locked-out\nassertTrue(x);\n');
  let result = await capture(() => check(dir));
  assert.equal(result.code, 1);
  assert.match(result.out, /old-login\/lockout\/locked-out is cited in OldTest\.java but there is no spec "old-login"/);

  rmSync(join(dir, 'specline/specs'), { recursive: true });
  result = await capture(() => check(dir));
  assert.equal(result.code, 1);
  assert.match(result.out, /no spec "old-login"/);
});

test('--results finds a failing test whose name holds an unescaped ">"', () => {
  const file = join(tmp(), 'r.xml');
  writeFileSync(file, '<testsuite><testcase name="a > b/> spec: a/b/c"><failure/></testcase><testcase name=\'x > spec: d/e/f\'/></testsuite>');
  assert.deepEqual([...readResults(file).results], [['a/b/c', 'failed'], ['d/e/f', 'passed']]);
});

test('assertions of property-based tests count as assertions', () => {
  const bodies = {
    'a.rs': 'proptest! { fn p(n in 0..9) { prop_assert_eq!(f(n), 0); } }',
    'b.test.js': 'fc.assert(fc.property(fc.nat(), (n) => f(n) === 0));',
    'c.py': '@given(integers())\ndef test_p(n):\n    assert f(n) == 0',
  };
  for (const [file, body] of Object.entries(bodies)) {
    const dir = tmp();
    writeFileSync(join(dir, file), `// spec: a/b/c\n${body}\n`);
    const asserted = new Set();
    findCitations(dir, asserted);
    assert.ok(asserted.has('a/b/c'), file);
  }
});
