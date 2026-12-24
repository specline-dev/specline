# Frontend Coding Standards

Rules every implementation plan must follow when writing frontend code. Keep to what an
agent cannot infer by reading the code. Delete what does not apply.

## Stack

- <!-- framework, language, styling, component library, build tool -->

## Components and state

- <!-- server vs client components, state management, data fetching -->

## Style and naming

- <!-- file naming, hooks, forms and validation, accessibility -->

## Testing

- For each scenario, cite an existing test that asserts its THEN. Strengthen an existing test when it nearly covers the outcome; add a focused test only when coverage is missing. Choose a level that can observe the outcome: use the rendered component or drive the page for user-visible behavior, and use a unit test for an isolated rule when that proves the stated outcome.
- Mock only the network edge and the clock. Never mock your own components or hooks.
- Cite each relevant scenario with `spec: <id>` in the runner-reported test name, optionally followed by the scenario name. One test may cite several scenarios when it asserts each of them; repeat `spec:` for every id (`spec: a/b/c; spec: d/e/f`). A scenario may be cited by several tests. Name test functions after the behavior (`rejects an expired link`), not after the scenario id.
- Follow the repository's normal test file naming and organization. Reuse an existing test when it proves the scenario; don't create another file just to carry the citation.
- Make the GIVEN and WHEN clear, then assert what the user sees or what the scenario's THEN names, not that a mock was called.
- <!-- test tools: unit/component/end-to-end test runners and full-suite command -->
