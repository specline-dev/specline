# Commands

All commands accept an optional project directory as the last argument, for example `specline check ../other-repo`. Every command accepts `--help`, and an unknown option is an error.

| Command | What it does | Exit code 1 when |
|---|---|---|
| `init [dir] [--setup S] [--specs PATH] [--no-skills]` | Scaffolds `specline/` for a [setup](setups.md) and installs the Claude Code [skills](skills.md) into `.claude/skills/`. Never overwrites existing files. | the setup is unknown, or `--specs` is used with a setup that can't take it |
| `new <capability> [dir]` | Creates `specs/<capability>/spec.md` from a starter template with every placeholder marked `TODO`. Writes into the specs repo when the repo points at one. | the name is not kebab-case, the capability exists, or `specline/` is missing |
| `check [dir]` | Validates structure and spec format. Fast and offline; safe for CI and pre-commit. | any error is found (warnings do not fail) |
| `plan <capability> [dir] [--side S] [--standards a,b] [--force]` | Writes the planning prompt to `plan.md`. | the spec is missing or invalid, a standard is unknown, no standards exist, or `plan.md` already holds a written plan (use `--force`) |
| `verify <capability> [dir]` | Reports which scenarios are cited by tests. | a scenario has no test, or a citation points at a scenario that no longer exists |

## new

The starter spec has a title, a Purpose, and one requirement with one scenario. Replace every `TODO`: `check` warns until you do. See [Spec format](spec-format.md).

## plan

Writes the prompt to `specline/specs/<capability>/plan.md` and tells you where. Then ask your agent to follow the instructions in that file; it replaces the file with the plan:

```bash
specline plan password-reset
# in your agent: "Follow specline/specs/password-reset/plan.md"
# then:          "Implement the plan specline/specs/password-reset/plan.md"
```

There is no implement command, because your agent already knows how. The plan's first step is the tests, each citing a scenario id, and the code follows.

The file starts with a marker comment, so specline can tell a prompt from a plan. `check` warns while `plan.md` is still the prompt, and `verify` ignores it. Running `plan` again replaces an unwritten prompt, but refuses to overwrite a plan your agent has written unless you pass `--force`.

The prompt contains the instructions, the standards, a trimmed project file tree, the test status, the list of scenario ids, and the spec. The instructions require the agent to:

- follow the standards, and list any conflict under "Deviations" instead of breaking a standard silently
- plan only what belongs in this repo, and list the other scenarios under "Not in this repo"
- read the existing code first
- write the tests before the implementation, each citing its scenario id
- end with a step that runs the full test suite, and treat the capability as done only when it passes
- write `plan.md` with steps, a scenario-to-test table, the scenarios not in this repo, and the deviations

**Changing a spec later.** When some scenarios already have tests, the prompt includes their status and tells the agent to plan only the scenarios with no test yet, and to touch a tested one only if its test no longer matches the spec. Edit the spec, then run `specline plan <capability> --force`.

**Which standards.** By default every file of this repo's side plus flat files such as `shared.md`. A side is any folder under `specline/standards/`. The side comes from `--side`, then `specline/config.json`, then the only side that has standards. With several sides and no `--side`, the plan covers all of them. To inject less, narrow it: `--standards coding,database` resolves each name to `<side>/<name>` first, then to a flat file.

The file tree skips `node_modules`, `target`, `build`, `dist`, `.git` and similar folders. The command only writes the prompt; it does not run an agent.

## verify

A test cites a scenario with `specline: <id>` anywhere in a source file (display name, annotation or comment):

```java
@Test
@DisplayName("specline: password-reset/link-expiry/expired-link-rejected")
void expiredLinkRejected() { ... }
```

Output lists each scenario as `ok`, `MISSING` (with the exact line to add) or `n/a`, and flags `ORPHAN` citations. A scenario is `n/a` when this repo's `plan.md` lists it under `## Not in this repo` and no test here cites it.

This default check is fast and deterministic, so it suits CI. It proves a test cites each scenario, not that the test is meaningful or passes. specline never runs your tests: the plan tells your agent to run the suite, and CI should run it too. Source files are found by extension (Java, Kotlin, TypeScript, JavaScript, Python, Go and others). For a real judgement, use the `specline-verify` [skill](skills.md).
