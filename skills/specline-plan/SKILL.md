---
name: specline-plan
description: Plan the implementation of a specline spec in this repository. Use when the user wants to plan, break down or start implementing a capability, or says "specline plan" or "generate plan". Reads the spec and this repo's standards and code, then writes plan.md. Plans only; does not write code.
---

# Plan a capability

Turn a spec into an implementation plan for this repository that follows its standards.

**Planning boundary:** this skill writes one file, `plan.md`. Do not write or change code or tests, and do not edit the spec. When the plan is done, stop and tell the user the next step: run the `specline-implement` skill, for example `/specline-implement <capability>`, or ask the agent to implement the plan `specline/specs/<capability>/plan.md`.

## Steps

1. **Pick the capability.** Use the one the user named, or list the specs and ask. Confirm a `specline/` folder exists; if not, tell the user to run `specline init` and stop. Planning runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Read the spec.** It is at `specline/specs/<capability>/spec.md`, or in the specs repo when `specline/config.json` has a `specs` path (relative to this repo's root). Run `specline check` first. Missing citations or `testedIn` coverage for this capability's scenarios are expected before implementation or adoption; do not block planning on those alone. Stop for invalid spec structure, config errors, orphan citations, or unrelated check errors and resolve them with the user. A spec describes the whole product and never says which repository does what.

3. **Read the relevant standards.** Standards are mandatory, but read only those that apply to this change. Use the request and affected code to choose relevant area folders and topic files (for example, backend testing for a backend behavior change). Include shared standards when the behavior crosses or depends on shared contracts. In a monorepo, include both backend and frontend standards when both areas are involved. Do not make the user name an area when the code makes it clear; ask only when the boundary is genuinely ambiguous.

4. **Read the existing code.** Reuse what exists and ground each step in real files and names. Do not invent structure the project does not have. Search for `spec:` to see which scenarios already have tests here.

5. **Work out the scenario ids.** Each scenario's id is `<capability>/<requirement>/<scenario>`, with each part lowercased, and runs of other characters replaced by a single hyphen. For example `password-reset/link-expiry/expired-link-rejected`. Tests cite it as `spec: <id>`.

6. **Decide what belongs in this repo.** If the specs repo's `specline/config.json` has `testedIn`, follow it: include the scenarios it names for this repo, and list those it names only for other repos under Not in this repo. A scenario named for several repos belongs in each of their plans. If `testedIn` conflicts with the code or product boundary, flag it for the user to resolve instead of silently changing it. For scenarios it does not list, decide from the spec and code which scenarios this repository implements. Do not add behavior the spec does not describe, and do not drop any that belongs here. Every repo named in `testedIn` must be listed under `repos` so `specline check` can find its tests.

7. **Write `specline/specs/<capability>/plan.md`.** If a plan is already there, ask whether to replace it. Order the steps by dependency, each small enough for one pull request, naming the public entry point (API, page, command or function, with its inputs, outputs and errors) that exposes each scenario, with these rules:
   - Every step complies with the standards: coding, architecture and data handling. If a step would break a standard, change the step. If the spec cannot be met without breaking one, stop and list the conflict under Deviations for a human. Never deviate silently.
   - Plan implementation steps only. Do not prescribe a separate test for every scenario; `specline-implement` maps scenarios to existing tests and adds coverage only where needed.
   - Where code for some scenarios already exists, plan changes only for what the spec needs that the code lacks.

   Use this format:
   - `# Plan: <capability>`
   - `## Steps`: numbered, each naming the files it touches
   - `## Scenarios in this repo`: the scenario ids this repository implements, one per line, so `specline-implement` knows which behaviors to map to tests. Add an existing test path after an id when one already proves it.
   - `## Not in this repo`: the scenario ids this repository does not implement, one per line, or `None`. This is for the reader only: `specline check` does not read it.
   - `## Deviations`: conflicts with the standards, or `None`

8. **Report.** Give the path, the number of steps, any Deviations that need a human decision, and the scenarios left under Not in this repo. Then tell the user what to say next: `/specline-implement <capability>` (or "Implement <capability>"). Stop there; do not start implementing.

## Guardrails

- Add nothing the spec does not describe, and drop nothing that belongs in this repo.
- If the spec seems wrong or incomplete, say so instead of planning around it. Fixing it means `specline-new` or an edit by the user.
