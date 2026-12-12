# Commands

Both commands accept an optional project directory as the last argument, for example `specline check ../other-repo`. Every command accepts `--help`, and an unknown option is an error.

| Command | What it does | Exit code 1 when |
|---|---|---|
| `init [dir] [--setup S] [--specs PATH] [--no-skills]` | Scaffolds `specline/` for a [setup](setups.md) and installs the [skills](skills.md) into `.claude/skills/` and `.agents/skills/`. Never overwrites existing files. | the setup is unknown, or `--specs` is used with a setup that can't take it |
| `check [dir] [--json]` | Validates the folder structure and every spec. For each capability that has a `plan.md`, also checks that every scenario is cited by a test. Fast and offline; safe for CI and pre-commit. | any error is found (warnings do not fail) |

Writing specs, planning and verifying are done by your agent through the [skills](skills.md), not by commands.

## check

What `check` verifies about the specs is listed in [Spec format](spec-format.md#what-specline-check-verifies).

**Tests.** A test cites a scenario with `specline: <id>` anywhere in a source file (display name, annotation or comment):

```java
@Test
@DisplayName("specline: password-reset/link-expiry/expired-link-rejected")
void expiredLinkRejected() { ... }
```

A capability with a written `plan.md` is one this repo implements, so for it `check` lists each scenario as `ok` (with the test files that cite it) or `n/a`, and reports an `ERROR` for a scenario no test cites, or for a citation of a scenario that is no longer in the spec. A scenario is `n/a` when `plan.md` lists it under `## Not in this repo` and no test here cites it. That is how one spec serves a backend and a frontend repo. A capability with no `plan.md` yet only gets the spec checks and a warning.

**Stale plan.** `check` warns when `spec.md` changed after `plan.md` was written, because the plan may no longer match the spec. It dates a file by its last git commit, or by its modified time when the file has local changes or is not in git. Ask your agent for a new plan. Code that has moved ahead of the spec cannot be found mechanically; `specline-verify` looks for it.

**Weak tests.** `check` warns when a cited test has no assertion near its citation: none of `assert`, `expect`, `verify`, `toBe`, `toThrow`, `raises` and similar words appears in the 40 lines after it. Citations within 3 lines of each other count as one test, so one test may cite several scenarios. It is a text heuristic and only warns; `specline-verify` reads the test and judges it.

Source files are found by extension (Java, Kotlin, TypeScript, JavaScript, Python, Go and others), skipping folders such as `node_modules`, `target`, `build` and `specline`.

**JSON.** `check --json` prints one JSON object instead of the text report, and uses the same exit code. A fatal problem, such as a missing `specline/` folder, is `{ "error": "..." }`. Otherwise:

```json
{
  "capabilities": 1,
  "errors": 1,
  "warnings": 0,
  "issues": [{ "level": "error", "where": "specline/specs/password-reset", "message": "..." }],
  "scenarios": [{ "id": "password-reset/link-expiry/expired-link-rejected", "status": "ok", "files": ["src/test/ResetTest.java"] }]
}
```

`status` is `ok`, `n/a` or `missing`. Only capabilities with a `plan.md` list scenarios.

**specline never runs your tests.** `check` proves a test cites each scenario, not that the test is meaningful or passes. The plan tells your agent to run the suite, and CI should run it too. For a real judgement of whether the spec is implemented, ask your agent to verify it with the `specline-verify` [skill](skills.md).
