---
name: specline-implement
description: Implement a specline plan in this repository, scenario tests first. Use when the user wants to implement or build a capability, or says "specline implement" or "implement the plan". Writes a test for each scenario, watches it fail, then follows plan.md and this repo's standards until the tests pass, and ends with the test results checked by specline.
---

# Implement a capability

Write a test for each scenario of the spec and watch it fail, then build what the plan describes until the tests pass.

**Boundary:** write code and tests in this repository only. Do not edit the spec or the plan. If the plan or the spec seems wrong, or a standard cannot be met, stop and tell the user instead of working around it.

## Steps

1. **Pick the capability.** Use the one the user named, or list the folders under `specline/specs/` and ask. Confirm a `specline/` folder exists, and that `specline/specs/<capability>/plan.md` exists; if not, tell the user to plan it first (the `specline-plan` skill) and stop. Implementing runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Read the inputs.** The spec (`specline/specs/<capability>/spec.md`, or in the specs repo when `specline/config.json` has a `specs` path), the plan, and the standards the plan relies on. If the plan still holds the planning prompt, or the spec has format/config errors, orphan citations, or unrelated check errors, tell the user and stop. Missing citations or `testedIn` coverage for scenarios listed in this plan are expected: step 3 will add citations to existing tests or write tests for uncovered behavior. If `plan.md` is older than `spec.md` (`specline check` warns about it), say so and ask whether to continue.

3. **Write the scenario tests first.** For each scenario under "Scenarios in this repo" in the plan, write a test from the scenario in the spec, through the public entry point the plan names, following the convention below and the testing standards. A scenario that already has a test only needs the `spec: <id>` citation added, or a change if the test no longer matches the spec. If a test cannot compile or run because the entry point or a type its GIVEN needs does not exist yet, first add the smallest skeleton the plan names (a route that answers "not implemented", an empty type, a function that throws), with no behavior.

4. **Watch them fail.** Run the scenario tests. Each test for new behavior must fail on its THEN assertion, for the reason the scenario predicts. A compile error, a missing import or a crash in the GIVEN does not count: fix the test or the skeleton until it reaches the assertion. A test that passes before the behavior exists asserts too little, or the behavior is already there: tighten the assertion, or note that the scenario is already implemented. Tests for behavior that already exists should pass now.

5. **Implement the plan.** Follow its steps in order, following the standards, and add nothing the spec does not describe, until the scenario tests pass. Keep the existing tests passing after each step. Once a scenario test has failed for the right reason, do not change it to make it pass: change it only if it contradicts the spec, and list the change and the reason in the report.

6. **Run everything.** Run this repository's full test suite (find the command in its build files), producing a JUnit XML report if the tool can, and run `specline check --results <report path>` (plain `specline check` if there is no report). Fix every error. A warning that no assertion follows a citation means the test is probably empty: fix it.

7. **Report.** List what was built, the scenario tests added, which failed first and which already passed, any scenario test changed after it failed (with the reason), any step you could not follow and why, and the test result. Tell the user the next step: `Verify <capability>` (the `specline-verify` skill). Do not say the capability is verified: that is the next skill's judgment.

## Scenario test convention

- **Name.** Start the test's display name with `spec: <id>`, then the scenario name for readers: `spec: password-reset/link-expiry/expired-link-rejected - expired link is rejected`. Test reports carry the display name, which is how `specline check --results` matches a result to its scenario. Where the test function name cannot hold the id (for example pytest), put it in the parameter id or custom test name the runner reports, as the testing standards say; otherwise `--results` cannot match the result.
- **Citation.** One test per scenario by default. One parameterized test may cite several scenarios when it asserts each of them. Repeat the marker for every id, because the scanner reads only the id right after `spec:`: `spec: a/b/c; spec: d/e/f - <name>`.
- **File.** Put scenario tests in their own file, named after the capability, then `Scenario`, then the runner's usual test suffix, in the repo's normal test folder: `PasswordResetScenarioTest.java`, `password-reset.scenario.test.ts`, `test_password_reset_scenario.py`, `password_reset_scenario_test.go`. This keeps them apart from unit and integration tests and lets you run only them. One file per capability; split by requirement (`PasswordResetLinkExpiryScenarioTest`) if it grows large. Unit and integration tests keep the names of the code they cover.
- **Structure.** Mark GIVEN, WHEN and THEN with comments or the framework's own blocks, in the scenario's order: set up the GIVEN, perform the WHEN through the public interface, assert the THEN.
- **Assertions.** Assert the outcome the scenario's THEN names (status and body, rendered text, stored state). Do not assert only that a mock was called.
- **Level.** Test through the public interface, as the testing standards say. A unit test is enough when the scenario's rule lives in one function.

## Guardrails

- A scenario test comes from the scenario, never from reading what the code happens to do.
- A scenario test that passed before the behavior existed proves nothing.
- If the plan conflicts with a standard or cannot be followed, stop and report it. Never deviate silently.
- Do not change the spec or the plan, and do not add behavior or scenarios of your own.
