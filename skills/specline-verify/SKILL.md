---
name: specline-verify
description: Verify that the implementation matches a specline spec. Use when the user wants to check, verify or review that a capability is implemented correctly and tested, before merging, or says "specline verify" or "verify the spec". Runs "specline check", then judges the tests and code against the spec and the standards. Reports only; does not change code.
---

# Verify a capability against its spec

Judge whether this repository really implements the capability's spec: every scenario tested meaningfully, the code correct, the tests passing, the standards followed.

**Boundary:** report only. Do not edit code, tests, the spec or the plan in the user's working tree; the trials in step 5 happen in a temporary copy. If the user wants the problems fixed, list them and let them ask.

## Steps

1. **Pick the capability.** Use the one the user named, or list the folders under the specs directory and ask. Confirm a `specline/` folder exists; if not, tell the user to run `specline init` and stop. Verification runs from a code repo, not from a specs-only repo (`"role": "specs"` in `specline/config.json`). That config file is optional and usually absent; check the listing of `specline/` to see whether it exists; never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it.

2. **Get the facts.** Run this repository's test suite with a JUnit XML report if it can produce one (find the command in the testing standards or build files), then run `specline check --results <report path>` (add the project directory as the last argument for another repo); without a report, run plain `specline check`. With results, each `cited` scenario also shows `passing`, `FAILING`, `skipped` or `no result`, and a failing test is an `ERROR`. It lists every scenario as `cited` (with source files, in this repo or another listed in `repos`, containing a matching reference), and reports a missing reference or a reference to a scenario that no longer exists as an `ERROR`. A warning that no assertion follows a citation is a lead for the *weak test* judgment below. A citation is only a traceability match: it does not establish that the source file is a test or that the test is meaningful. Exit code 1 means there are errors; the output is still the facts. A warning that a scenario changed after its test means the test may still prove the old wording: compare the two, and judge it a *weak test* if it does. The warning clears only when the test file changes, so if the test still holds, say so. A warning that `spec.md` changed after `plan.md` means the plan may be stale; mention it and judge against the spec. If the spec itself is invalid, tell the user to fix that first (`specline-new`) and stop. A plan is optional.

3. **Read the inputs.**
   - The spec: `specline/specs/<capability>/spec.md`, in the specs repo when `specline/config.json` has a `specs` path (relative to this repo's root).
   - The plan: `specline/specs/<capability>/plan.md` in this repo, if it exists. If it still holds the planning prompt instead of a plan, say so and carry on without it.
   - The standards for this repo: the files in `specline/standards/`, including its folders (such as `backend/` or `frontend/`) and flat files such as `shared.md`. In a monorepo with several folders, ask which part to verify.

4. **Judge.**
   - **Scenarios.** For each `cited` scenario, inspect the cited test and the code it exercises. The test may be a unit, integration or end-to-end test. Confirm it meaningfully asserts the scenario's THEN, then decide:
     - *verified*: the test sets up the WHEN/GIVEN, asserts the THEN, and the code delivers it
     - *weak test*: it cites the scenario but does not really assert the outcome (empty body, wrong assertion, the behavior mocked away), or the scenario covers "any" input and the test tries a single example, or generates inputs that miss the cases that matter
     - *diverges*: the code does something different from the scenario or its requirement

     If git history or the implementation report shows a new test was changed after it first failed, check the change against the spec: a test loosened to fit the code is a *weak test*.

     Treat a scenario with no citation as a failure and say what test evidence is needed. A citation outside a test does not count as coverage. If a cited test has no result in the supplied report, check whether it ran and whether the runner-reported name contains the scenario id before calling it verified. Report citations to scenarios that do not exist.
   - **Requirements.** Where a requirement's SHALL statement says more than its scenarios do, check the code for that too. Also look for the spec being behind the code: use `git log` on the spec and on this capability's code and tests, and report behavior added since the spec last changed that no requirement describes. List it under Should fix as "spec is behind the code" with the fix (add the requirement through `specline-new`, or remove the behavior). Report undescribed behavior otherwise only if it contradicts the spec.
   - **Tests.** Run this repository's full test suite (find the command in the testing standards or build files) and report failures. If you cannot run it, say "tests not run" and why.
   - **Standards.** Review the files this capability added or changed (use `plan.md` and git) against the standards. Report real violations only, each with the rule it breaks. Check that every item under Deviations in `plan.md` was a deliberate decision.

5. **Try to prove the tests wrong.** A test can pass and still prove nothing. Work in a temporary copy of the repository outside the working tree, including uncommitted changes, and delete it afterwards. Make sure the tests there use a separate database or other state from the user's, and run only the relevant tests. If a copy cannot build or run here, skip this step and say so; never break the user's working tree instead.
   - **Break the code.** Take the scenarios that are new or changed, and those where a mistake is costly (security, money, data loss); if there are many, take the five riskiest and name the ones you left out. For each, make one small change to the code that violates the THEN, such as turning a 30 minute limit into 300 or removing a check, and run its cited tests. At least one must fail on its assertion; a compile error does not count. If all still pass, the scenario is a *weak test*: report the change that went unnoticed. Undo each change before the next.
   - **Combine scenarios.** Pick two or three combinations of this spec's scenarios that no test covers, such as a link that is both expired and already used, and try each with a throwaway test in the copy. If the result contradicts a requirement, the scenario *diverges*. If the spec does not decide the outcome, list it under Suggestions as a question for the spec.

6. **Report.**
   - A table with one row each for Scenarios (for example "5/6 verified"), Tests (passed, failed or not run) and Standards (clean or N violations).
   - Then three lists, each item with `file:line`, what is wrong and the specific fix:
     - **Must fix:** missing or diverging scenarios, failing tests
     - **Should fix:** weak tests, standards violations
     - **Suggestions:** anything minor
   - Say which scenarios you broke the code for and whether a test noticed, and which combinations you tried.
   - Finish with one line. Say "Verified" only if every applicable scenario is verified, the tests passed and there is nothing under Must fix. Otherwise say what blocks it, and name every check you could not perform. Never claim a check you skipped.

## Guardrails

- Check only what is above. Do not add dimensions of your own, such as task completion or design review: specline has neither.
- When unsure, choose the lower severity. Do not nitpick style.
