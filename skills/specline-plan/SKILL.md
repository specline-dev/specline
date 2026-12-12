---
name: specline-plan
description: Plan the implementation of a specline spec in this repository. Use when the user wants to plan, break down or start implementing a capability, or says "specline plan" or "generate plan". Runs "specline plan", then follows the prompt it writes to produce plan.md. Plans only; does not write code.
---

# Plan a capability

Turn a spec into an implementation plan for this repository that follows its standards.

**Planning boundary:** this skill writes one file, `plan.md`. Do not write or change code or tests, and do not edit the spec. When the plan is done, stop and tell the user the next step: prompt the agent with `Implement the plan specline/specs/<capability>/plan.md`.

## Steps

1. **Pick the capability.** Use the one the user named, or list the specs and ask. Confirm a `specline/` folder exists; if not, tell the user to run `specline init` and stop. Planning runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`).

2. **Generate the prompt.** Run `specline plan <capability>`. Add the project directory as the last argument for another repo, `--side <name>` to plan one side of a monorepo (the default plans all sides), and `--standards a,b` only if the user asks to narrow the standards.
   - If it fails, show its message and stop. Fix a broken spec with the user first (`specline check`).
   - If it says `plan.md` already holds a plan, ask the user whether to replace it. Re-run with `--force` only if they say yes.

3. **Follow the prompt.** The command wrote it to `specline/specs/<capability>/plan.md`. Read that file in full: it has the rules, the standards, the project tree, the scenario ids and the spec. Do exactly what it says. In particular:
   - the standards are mandatory; a conflict goes under Deviations, never silently ignored
   - read the existing code before planning, and ground each step in real files
   - plan only what belongs in this repository, and list the other scenarios under Not in this repo
   - make the first step the tests, one per scenario, each citing `specline: <id>`
   - make the last step running this repository's full test suite (name the command), since specline does not run tests

4. **Replace the file.** Overwrite `plan.md` entirely with the plan, in the format the prompt gives. Leave no part of the prompt behind, since `check` warns while the prompt remains.

5. **Report.** Give the path, the number of steps, any Deviations that need a human decision, and the scenarios left under Not in this repo. Then tell the user what to say next, using the real path: `Implement the plan specline/specs/<capability>/plan.md`. Stop there; do not start implementing.

## Guardrails

- Add nothing the spec does not describe, and drop nothing that belongs in this repo.
- If the spec seems wrong or incomplete, say so instead of planning around it. Fixing it means `specline-new` or an edit by the user.
