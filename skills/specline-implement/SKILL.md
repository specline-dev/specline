---
name: specline-implement
description: Implement a specline plan in this repository, using existing tests as scenario evidence and adding tests for uncovered behavior. Use when the user wants to implement or build a capability, or says "specline implement" or "implement the plan". Writes new tests from the spec before code, then follows plan.md and this repo's standards until tests pass, and ends with test results checked by specline.
---

# Implement a capability

Map each scenario in the spec to an existing test that proves its outcome. Add and watch a test fail only when existing tests leave a behavior uncovered, then build what the plan describes until the tests pass.

**Boundary:** write code and tests in this repository only. Do not edit the spec or the plan. If the plan or the spec seems wrong, or a standard cannot be met, stop and tell the user instead of working around it.

## Steps

1. **Pick the capability.** Use the one the user named, or list the folders under `specline/specs/` and ask. Confirm a `specline/` folder exists, and that `specline/specs/<capability>/plan.md` exists; if not, tell the user to plan it first (the `specline-plan` skill) and stop. Implementing runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Read the inputs.** The spec (`specline/specs/<capability>/spec.md`, or in the specs repo when `specline/config.json` has a `specs` path), the plan, and the standards the plan relies on. If the plan still holds the planning prompt, or the spec has format/config errors, orphan citations, or unrelated check errors, tell the user and stop. Missing citations or `testedIn` coverage for scenarios listed in this plan are expected: step 3 will cite tests that already prove the behavior or add tests for uncovered behavior. Unit, integration and end-to-end tests all count when their assertions prove the scenario. If `plan.md` is older than `spec.md` (`specline check` warns about it), say so and ask whether to continue.

3. **Map scenarios to tests and fill gaps.** For each scenario under "Scenarios in this repo" in the plan, find existing tests whose assertions prove the THEN as the spec states it, not merely what the code currently does. Cite those tests with `spec: <id>` in a report-visible test name. Do not add a duplicate test when existing coverage is sufficient. If `specline check` warns that a scenario changed after its test, compare the test with the scenario as it reads now and update it if it no longer proves it. If an existing test nearly covers the scenario, strengthen it when that fits its purpose; otherwise add a focused test from the scenario, at the lowest level that can observe the stated outcome, following this skill's convention and the testing standards. A new or strengthened test for new behavior must reach its THEN assertion before implementation. If it cannot compile or run because the public entry point or a type its GIVEN needs does not exist yet, first add the smallest skeleton the plan names, with no behavior.

4. **Check new and strengthened tests.** Run every test you wrote or strengthened before implementation. Each test for new behavior must fail on its THEN assertion for the reason the scenario predicts. A compile error, missing import or crash in setup does not count: fix the test or skeleton until it reaches the assertion. A test that passes before implementation may have a weak assertion or the behavior may already exist; inspect it and report which. Tests for behavior that already exists should pass now.

5. **Implement the plan.** Follow its steps in order, following the standards, and add nothing the spec does not describe, until the new and strengthened tests pass. Keep existing tests passing after each step. Once a new or strengthened test has failed for the right reason, do not change it to make it pass: change it only if it contradicts the spec, and list the change and reason in the report.

6. **Run everything.** Run this repository's full test suite (find the command in its build files or testing standards), producing a JUnit XML report if the tool can, and run `specline check --results <report path>` (plain `specline check` if there is no report). Fix every error. A warning that no assertion follows a citation means the test may be empty: inspect and fix it.

7. **Report.** List what was built, how scenarios map to existing tests, any tests added for uncovered behavior, which new or strengthened tests failed first and which tests passed, any test changed after it failed (with the reason), any step you could not follow and why, and the test result. Tell the user the next step: `Verify <capability>` (the `specline-verify` skill). Do not say the capability is verified: that is the next skill's judgment.

## Spec-linked test convention

- **Name.** Add `spec: <id>` to the runner-reported test name, followed by a short scenario name when useful: `spec: password-reset/link-expiry/expired-link-rejected - expired link is rejected`. Keep the test method or function name in the repo's normal style; the existing test may be named after a behavior, component or function. A parameterized test may cite several scenarios if it asserts each one; repeat `spec:` for every id (`spec: a/b/c; spec: d/e/f`). Put the id in a parameter id or custom reported name when the runner needs that for JUnit matching.
- **File and level.** Keep the test in the existing unit, integration or end-to-end suite that best verifies the THEN. Follow the repo's normal file naming and organization. Reuse an existing test when it proves the scenario; don't create another file just to carry the citation.
- **Assertions.** Assert the observable outcome the scenario's THEN names, such as status and body, rendered text or stored state. Do not assert only that a mock was called or that an internal method ran.
- **Rules that always hold.** When a scenario covers "any" input or order, one example does not prove it. If the repo already has a property-based testing library (such as fast-check, Hypothesis, jqwik or proptest), use it: generate inputs within the limits the spec gives and assert the THEN for each. Compare with what the spec says, not with a copy of the code's own calculation. If a run fails, keep the smallest failing input as an ordinary test too. Without such a library, use a parameterized test with the boundaries and several varied cases, and mention in the report that a library would cover more. Never add a dependency without asking.
- **Setup and action.** Make the GIVEN and WHEN clear in the test. Exercise the lowest public boundary that can prove the THEN without mocking away behavior the spec requires.

## Guardrails

- A test for a scenario, new or existing, is judged against the spec, never against what the code happens to do.
- A new or strengthened test that passed before the behavior existed may assert too little; inspect it before counting it as evidence.
- If the plan conflicts with a standard or cannot be followed, stop and report it. Never deviate silently.
- Do not change the spec or the plan, and do not add behavior or scenarios of your own.
