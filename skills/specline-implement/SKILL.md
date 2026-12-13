---
name: specline-implement
description: Implement a specline plan in this repository, one scenario at a time, writing each scenario's test before its code. Use when the user wants to implement or build a capability, or says "specline implement" or "implement the plan". Follows plan.md and this repo's standards, ends with the test results checked by specline.
---

# Implement a capability

Build what the plan describes, scenario by scenario, so every scenario of the spec has a test that failed first and passes at the end.

**Boundary:** write code and tests in this repository only. Do not edit the spec or the plan. If the plan or the spec seems wrong, or a standard cannot be met, stop and tell the user instead of working around it.

## Steps

1. **Pick the capability.** Use the one the user named, or list the folders under `specline/specs/` and ask. Confirm a `specline/` folder exists, and that `specline/specs/<capability>/plan.md` exists; if not, tell the user to plan it first (the `specline-plan` skill) and stop. Implementing runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Read the inputs.** The spec (`specline/specs/<capability>/spec.md`, or in the specs repo when `specline/config.json` has a `specs` path), the plan, and the standards the plan relies on. Run `specline check` for the facts: which scenarios already have a test. If the plan still holds the planning prompt instead of a plan, or the spec has errors, tell the user and stop. If `plan.md` is older than `spec.md` (`check` warns about it), say so and ask whether to continue.

3. **Work one scenario at a time,** in the order of the plan. For each scenario this repository implements:
   - **Entry point.** Make the public entry point the plan names (route, page, command) exist and compile, returning "not implemented", so the test can call it. Do not start on the internals.
   - **Test first.** Write the test from the scenario's GIVEN/WHEN/THEN, not from the code: set up the GIVEN, perform the WHEN through the public interface, assert the THEN. Follow the testing standards. Name the test with `spec: <id>` first, optionally followed by the scenario name for readers, so `specline check --results` can match its result; one parameterized test may cite several scenarios when it asserts each of them. Show GIVEN, WHEN and THEN with comments or the framework's own blocks, and assert the outcome the THEN names (status and body, rendered text, stored state), not just that a mock was called.
   - **See it fail.** Run only that test. It must fail because the behavior is missing, not because of a compile or setup error; fix the test until it does. If it already passes, the test asserts too little or the behavior already exists: say which.
   - **Implement.** Write the smallest code that makes it pass, following the standards and the plan's steps. Add nothing the spec does not describe.
   - **See it pass.** Run the test, then the tests that were passing before, and fix what you broke.

   Where a scenario already has a test, add only the missing `spec: <id>` citation, or change the test if it no longer matches the spec. Do not weaken or delete a test to make it pass.

4. **Run everything.** Run this repository's full test suite (find the command in its build files), producing a JUnit XML report if the tool can, then `specline check --results <report path>` (plain `specline check` if there is no report). Fix every error. A warning that no assertion follows a citation means the test is probably empty: fix it.

5. **Report.** List the scenarios done, the tests added, any step you could not follow and why, and the test result. Tell the user the next step: `Verify <capability>` (the `specline-verify` skill). Do not say the capability is verified: that is the next skill's judgment.

## Guardrails

- A test comes from the scenario, never from reading what the code happens to do.
- If the plan conflicts with a standard or cannot be followed, stop and report it. Never deviate silently.
- Do not change the spec or the plan, and do not add behavior or scenarios of your own.
