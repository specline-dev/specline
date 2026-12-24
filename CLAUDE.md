# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

specline is a zero-dependency Node.js (>=18, ES modules) CLI for spec-driven development. The spec is the only durable artifact; plans are disposable files the user's agent writes and follows.

## Design principles

The goal is the leanest, most intuitive spec-driven framework possible (see also `CONTRIBUTING.md`). Apply these to every change:

- **Few files, short chain of commands.** Do not add markdown files, commands, flags or config keys that add no value. Each one must earn its place, and adding a dependency is almost certainly the wrong change. Prefer changing behavior over adding surface.
- **Use common words, never invented jargon.** Other frameworks coin names such as "constitution" (Spec Kit) or "steering" (Kiro) for what are essentially project rules and context. Say "coding standards", "architecture standards", "spec", "plan", "tests" instead (not "evals"). This applies to code, CLI output, docs, templates and skills.

## Commands

```bash
npm test                                   # node --test (no install step, no dependencies)
node --test --test-name-pattern="<regex>"  # run a single test by name
node src/cli.js --help                     # run the CLI from source
node src/cli.js init some-dir              # try a command against a scratch dir
```

There is no build or lint step. All tests live in `test/specline.test.js`. Update `README.md`/`docs/` when behavior changes.

## Architecture

`src/cli.js` is the entry point (the `bin`): it hand-parses flags per the `COMMANDS` table and dispatches to `init` and `check`. Each returns a process exit code, which `cli.js` assigns to `process.exitCode`. Pure logic (`validateSpec`, `compare`, `scenarioIds`) is kept separate from I/O so tests can call it directly.

The CLI is deliberately only `init` and `check`. Writing specs, planning, implementing and verifying need the agent's judgment, so they are skills (`skills/`), not commands.

Core flow: **spec -> plan -> map scenarios to existing tests and add tests for uncovered behavior -> implement -> verify**.

- **Scenario ids** (`src/scenarios.js`): every `#### Scenario` in a spec gets the id `<capability>/<requirement>/<scenario>`, each part lowercased and hyphenated. Tests cite it as `spec: <id>` in any comment, annotation or display name. The `specline-plan` skill re-states this rule in prose, so changing the id format means editing the skills too.
- **`project.js` / `loadProject`** resolves paths from the optional `specline/config.json` (`specs`, `role`, `repos`). Specs are read from `specsDir`, which can be in another repo, while standards and plans always live in the current repo. `role: "specs"` marks a specs-only repo, which has no standards or plans, and scans only the repos it lists. `repos`, read from the specs repo's config, lists every code repo whose source is scanned for citations.
- **`check`** validates the folder structure and spec format (`validateSpec`); errors fail, warnings do not. It scans the source of this repo plus every repo in `repos` (`src/citations.js`: `findAllCitations`, which skips `IGNORED_DIRS` and files over 1 MB) and requires 100% coverage of every valid spec: a scenario no repo cites, or an orphan citation, is an error. This is how one spec serves both a backend and a frontend repo. A listed repo that is not on disk is a warning and uncited scenarios become warnings too, since that repo may hold the test. A specs-only repo scans only the repos it lists. A cited scenario with no assertion-like word after its citation is a warning (`ASSERTION` in `citations.js`). `--results` (`src/results.js`) reads JUnit XML reports and matches tests to scenarios by `spec: <id>` in the test name: a failing test is an error, skipped or unnamed ones are warnings. A scenario whose wording changed after a file citing it is a stale-test warning (`staleTests` in `scenarios.js`, with git history from `modified.js`). Plans never decide what is checked (they are disposable), except for a stale-plan warning.
- **`standards.js`** only lists `specline/standards/**/*.md`, for `check`. Which standards apply to a plan is decided by the `specline-plan` skill from the folders that exist, not from config.
- **`init`** copies `templates/standards/` into `specline/` without overwriting, according to the `SETUPS` table (`monorepo`, `backend`, `frontend`, `specs`), and installs `skills/` twice, always replacing existing copies so re-running `init` updates them, into `.claude/skills/` (Claude Code) and `.agents/skills/` (Cursor, Codex, Gemini CLI). `package.json` `files` ships `src`, `templates` and `skills`.
- **`skills/`** are the agent skills (`specline-new`, `specline-plan`, `specline-implement`, `specline-verify`). They are part of the product, not wrappers: they hold the spec format, planning rules, test mapping and implementation procedure, and verification procedure. A change to what `check` reports may need a matching skill edit.

Specs describe the product, never a repository ("backend"/"frontend" belongs only in standards, config and plans). The spec format is documented in `docs/spec-format.md`.

## Conventions

- Keep it Node 18 compatible: no `import.meta.dirname` and the like, in `src/` or in the tests.
- Error messages say what went wrong and what to do next.
- Specs, plans and docs follow `docs/spec-format.md`.
- PRs are squash-merged with an imperative title. Branch names are `feat/…`, `fix/…` or `docs/…`. Bug fixes need a test that fails before the fix.
