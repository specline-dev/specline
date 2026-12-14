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

- Test each scenario through what the user sees and does (render the component or drive the page), not through its internals.
- Mock only the network edge and the clock. Never mock your own components or hooks.
- Use a unit test when the rule lives in one function, such as a formatter or validator.
- Cite the scenario with `spec: <id>` first in the test name (so test reports carry it), optionally followed by the scenario name. One parameterized test may cite several scenarios when it asserts each of them; repeat `spec:` for each id (`spec: a/b/c; spec: d/e/f`).
- Name the file `<capability>.scenario.test.<ext>`, so scenario tests stay apart from unit and component tests.
- Show GIVEN, WHEN and THEN with comments or the framework's own blocks, and assert what the user sees or what the scenario's THEN names, not that a mock was called.
- <!-- test tools: component test runner, end-to-end tool -->
