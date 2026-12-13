# Commands

Both commands accept an optional project directory as the last argument, for example `specline check ../other-repo`. Every command accepts `--help`, and an unknown option is an error.

| Command | What it does | Exit code 1 when |
|---|---|---|
| `init [dir] [--setup S] [--specs PATH] [--no-skills]` | Scaffolds `specline/` for a [setup](setups.md) and installs the [skills](skills.md) into `.claude/skills/` and `.agents/skills/`. Never overwrites existing files. | the setup is unknown, or `--specs` is used with a setup that can't take it |
| `check [dir]` | Validates the folder structure and every spec. In a code repo, checks that every scenario id of every spec is cited as `spec: <id>` in this repo's code, normally in a test. Fast and offline; safe for CI and pre-commit. | any error is found (warnings do not fail) |

Writing specs, planning and verifying are done by your agent through the [skills](skills.md), not by commands.

## check

What `check` verifies about the specs is listed in [Spec format](spec-format.md#what-specline-check-verifies).

**Scenario references.** A test should cite a scenario with `spec: <id>` in its display name, annotation or comment. `check` searches supported source files for that text; it does not determine whether a match is in a test. The marker is `spec:`, not the tool's name, so your tests do not depend on specline. If your tests still use the old `specline: <id>` marker, replace it with `spec: <id>`.

```java
@Test
@DisplayName("spec: password-reset/link-expiry/expired-link-rejected")
void expiredLinkRejected() { ... }
```

In a code repo, `check` requires 100% coverage: it reports found scenario references as `cited` (with the source files containing them), and reports an `ERROR` when a scenario has no citation or a source file cites a scenario that is no longer in the spec. Plans play no part, so you can delete them. A scenario is `n/a` when `specline/config.json` lists its id under `notInThisRepo` and no source file here cites it. That is how one spec serves a backend and a frontend repo:

```json
{ "specs": "../acme-specs", "notInThisRepo": ["password-reset/link-expiry/fresh-link-accepted"] }
```

A specs-only repo gets the spec checks only. In a repo that holds its own specs, a new spec fails `check` until its scenarios are cited, so write the tests with the spec.

**Stale plan.** `check` warns when `spec.md` changed after `plan.md` was written, because the plan may no longer match the spec. This is only a warning: a plan is never required. It dates a file by its last git commit, or by its modified time when the file has local changes or is not in git. Ask your agent for a new plan. Code that has moved ahead of the spec cannot be found mechanically; `specline-verify` looks for it.

Source files are found by extension (Java, Kotlin, TypeScript, JavaScript, Python, Go and others), skipping folders such as `node_modules`, `target`, `build` and `specline`.

**specline never runs or evaluates your tests.** `check` confirms that each citation exists in this repo's code; it does not prove that a reference points to a meaningful test or that the test passes. The plan tells your agent to run the suite, and CI should run it too. For a review of whether the spec is implemented, ask your agent to verify it with the `specline-verify` [skill](skills.md).
