---
name: specline-plan
description: Plan the implementation of a specline spec in this repository. Use when the user wants to plan, break down or start implementing a capability, or says "specline plan" or "generate plan". Reads the spec and this repo's standards and code, then writes plan.md. Plans only; does not write code.
---

# Plan a capability

Turn a spec into an implementation plan for this repository that follows its standards.

**Planning boundary:** this skill writes one file, `plan.md`. Do not write or change code or tests, and do not edit the spec. When the plan is done, stop and tell the user the next step: run the `specline-implement` skill, for example `/specline-implement <capability>`, or ask the agent to implement the plan `specline/specs/<capability>/plan.md`.

## Steps

1. **Pick the capability.** Use the one the user named, or list the specs and ask. Confirm a `specline/` folder exists; if not, tell the user to run `specline init` and stop. Planning runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Read the spec.** It is at `specline/specs/<capability>/spec.md`, or in the specs repo when `specline/config.json` has a `specs` path (relative to this repo's root). Run `specline check` first; if the spec has errors, fix them with the user before planning. A spec describes the whole product and never says which repository does what.

3. **Read the relevant standards.** Standards are mandatory, but read only those that apply to this change. Use the request and affected code to choose relevant area folders and topic files (for example, backend testing for a backend behavior change). Include shared standards when the behavior crosses or depends on shared contracts. In a monorepo, include both backend and frontend standards when both areas are involved. Do not make the user name an area when the code makes it clear; ask only when the boundary is genuinely ambiguous.

4. **Read the existing code.** Reuse what exists and ground each step in real files and names. Do not invent structure the project does not have. Search for `spec:` to see which scenarios already have tests here.

5. **Work out the scenario ids.** Each scenario's id is `<capability>/<requirement>/<scenario>`, with each part lowercased, and runs of other characters replaced by a single hyphen. For example `password-reset/link-expiry/expired-link-rejected`. Tests cite it as `spec: <id>`.

6. **Decide what belongs in this repo.** From the spec, the standards and the code, decide which scenarios this repository implements. Do not add behavior the spec does not describe, and do not drop any that belongs here. Scenarios another repository implements are left out of the steps and listed under Not in this repo; `specline check` finds their tests in that repository through `repos` in the specs repo's `specline/config.json`, so if it is not listed there, tell the user to add it.

7. **Write `specline/specs/<capability>/plan.md`.** If a plan is already there, ask whether to replace it. Order the steps by dependency, each small enough for one pull request, with these rules:
   - Every step complies with the standards: coding, architecture, data handling and testing. If a step would break a standard, change the step. If the spec cannot be met without breaking one, stop and list the conflict under Deviations for a human. Never deviate silently.
   - Work scenario by scenario, each test before its code. For each scenario, one step names the public entry point its test calls (the route, page or command, with request, response and error), then the test, then the implementation; `specline-implement` follows that order. One parameterized test may cite several scenarios when it asserts each of them. Each test cites every scenario id it covers exactly as `spec: <id>`, in its display name where the test runner reports it, so `specline check` can find it and match its result.
   - The last step runs this repository's full test suite (find the command in its build files) and fixes failures. The capability is done only when every test passes. specline does not run tests, so the plan names the command.
   - Where some scenarios already have tests, plan new tests and code only for the ones without, and for tested ones add a step only if the test no longer matches the spec. An existing test that covers a scenario but does not cite it yet (common when the spec was written from existing code) gets a step to add the `spec: <id>` citation, with no other change. List the existing tests in the table.

   Use this format:
   - `# Plan: <capability>`
   - `## Steps`: numbered, each naming the files it touches
   - `## Scenario tests`: a table mapping each scenario id this repository implements to its test: the file, the level (endpoint or unit), and the GIVEN, WHEN and THEN the test sets up, performs and asserts
   - `## Not in this repo`: the scenario ids this repository does not implement, one per line, or `None`. This is for the reader only: `specline check` does not read it.
   - `## Deviations`: conflicts with the standards, or `None`

8. **Report.** Give the path, the number of steps, any Deviations that need a human decision, and the scenarios left under Not in this repo. Then tell the user what to say next: `/specline-implement <capability>` (or "Implement <capability>"). Stop there; do not start implementing.

## Guardrails

- Add nothing the spec does not describe, and drop nothing that belongs in this repo.
- If the spec seems wrong or incomplete, say so instead of planning around it. Fixing it means `specline-new` or an edit by the user.
