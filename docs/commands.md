# Commands

Both commands accept an optional project directory as the last argument, for example `specline check ../other-repo`. Every command accepts `--help`, and an unknown option is an error.

| Command | What it does | Exit code 1 when |
|---|---|---|
| `init [dir] [--setup S] [--specs PATH] [--no-skills]` | Scaffolds `specline/` for a [setup](setups.md) and installs the [skills](skills.md) into `.claude/skills/` and `.agents/skills/`. Never overwrites existing standards or config; replaces the skills with this version's, so run it again after upgrading specline. | the setup is unknown, or `--specs` is used with a setup that can't take it |
| `check [dir] [--results PATH]` | Validates the folder structure and every spec. Checks that every scenario id is cited as `spec: <id>` in this repo's code or in the code repos listed in `repos`, normally in a test. Optional `testedIn` requires a citation in each named repo. Fast and offline; safe for CI and pre-commit. With `--results`, also reads your test reports. | any error is found, including a failing test in `--results` (warnings do not fail) |

Writing specs, planning, implementing and verifying are done by your agent through the [skills](skills.md), not by commands.

## check

What `check` verifies about the specs is listed in [Spec format](spec-format.md#what-specline-check-verifies).

**Scenario references.** A test that proves a scenario should cite it with `spec: <id>` in its display name, annotation or comment. One test may cite several scenarios when it asserts each of them, and several tests may cite one scenario. `check` searches supported source files for that text; it does not determine whether a match is in a test or whether the test is meaningful. The verify skill checks that. The marker is `spec:`, not the tool's name, so your tests do not depend on specline.

```java
@Test
@DisplayName("spec: password-reset/link-expiry/expired-link-rejected")
void expiredLinkRejected() { ... }
```

`check` requires complete references, meaning every scenario is cited at least once. It reports found references as `cited` (with the source files containing them) and a `reference completeness` count per capability, and reports an `ERROR` when no repo cites a scenario or a source file cites a scenario or a capability that is no longer in the specs. Plans play no part, so you can delete them.

A spec can be implemented by several repos, for example a backend and a frontend. List them once, in the specs repo's `specline/config.json` (paths relative to the specs repo):

```json
{ "role": "specs", "repos": ["../backend", "../frontend"] }
```

Each code repo only points at the specs (`{ "specs": "../acme-specs" }`). Running `check` in any of them, or in the specs repo, scans this repo and every listed repo, and a scenario counts as cited when any of them cites it. In a repo that holds its own specs, a new spec fails `check` until its scenarios are cited, so write the tests with the spec.

To require a scenario to be tested in a specific repo, add `testedIn` to the specs repo config; its keys are scenario ids and each value is one or more paths already listed in `repos`:

```json
{
  "role": "specs",
  "repos": ["../backend", "../frontend"],
  "testedIn": {
    "password-reset/link-expiry/expired-link-rejected": ["../backend"],
    "password-reset/reset-form/expired-link-message": ["../frontend"]
  }
}
```

For a scenario listed in `testedIn`, `check` requires a citation in every repo named for it and prints them beside the scenario as "must be tested in". If one of them is not on disk, `check` warns that coverage is partial. Scenarios not listed keep the any-repo rule. Update `testedIn` when scenario ids change.

If a listed repo is not on disk (for example a CI job that checks out only one repo), `check` warns that coverage is partial and reports uncited scenarios as warnings, not errors.

**Assertion warning.** `check` warns when a cited scenario has no assertion-like word (`assert`, `expect`, `should`, `verify`, `require`) within 30 lines after any of its citations, for example a `// spec: ...` comment above an empty test. It is a heuristic, so it is a warning, and `.feature` files are exempt.

**Test results.** `specline check --results <path>` reads JUnit XML reports (a file, or a folder searched for `.xml` files; Maven, Gradle, Jest with jest-junit, Vitest, pytest and others produce them) after you run your tests. A test is matched to a scenario when `spec: <id>` is in its name or class, so put the citation in the display name. A scenario shows as `passing`, `FAILING` or `skipped`. A failing test is an error. A skipped test, or a cited scenario that no test in the results names, is a warning. specline still does not run your tests: it reads what your test runner already produced. The path is relative to where you run the command.

```bash
mvn test && specline check --results target/surefire-reports
```

**Stale test.** `check` warns when a scenario's steps, or its requirement's text, changed after the test file citing it last changed, because the test may still prove the old wording. It compares the wording using git history, so reformatting, or adding another scenario, does not trigger it. The warning clears when the test file changes. It cannot see a test file that was changed for some other reason, and it needs full history: in GitHub Actions, set `fetch-depth: 0` on `actions/checkout`.

**Stale plan.** `check` warns when `spec.md` changed after `plan.md` was written, because the plan may no longer match the spec. This is only a warning: a plan is never required. It dates a file by its last git commit, or by its modified time when the file has local changes or is not in git. Ask your agent for a new plan. Code that has moved ahead of the spec cannot be found mechanically; `specline-verify` looks for it.

Source files are found by extension (Java, Kotlin, TypeScript, JavaScript, Python, Go and others), skipping folders such as `node_modules`, `target`, `build` and `specline`.

**Without `--results`, `check` reports reference completeness, not verification.** specline never runs or evaluates your tests. `check` confirms that each citation exists in this repo's code; it does not prove that a reference points to a meaningful test or that the test passes. The plan tells your agent to run the suite, and CI should run it too. For a review of whether the spec is implemented, ask your agent to verify it with the `specline-verify` [skill](skills.md).
