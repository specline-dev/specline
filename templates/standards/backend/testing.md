# Backend Testing Standards

1. **Test each scenario through the public interface.** A test for a spec scenario calls the real endpoint or entry point, not a service with its collaborators mocked. Set up the GIVEN, perform the WHEN, assert the THEN.
2. **Mock only the edges.** Fake the clock, outgoing email and third-party services. Never mock your own services, repositories or mappers.
3. **Use a real database** where the scenario touches data, not an in-memory substitute.
4. **A unit test is enough when the rule lives in one function**, such as a calculation or a validation. Say so in the plan instead of writing an endpoint test for it.
5. **Cite the scenario.** Each test names every scenario id it covers, `spec: <id>`, first in its display name (so test reports carry it), optionally followed by the scenario name for readers, for example `spec: password-reset/link-expiry/expired-link-rejected - expired link is rejected`. One parameterized test may cite several scenarios when it asserts each of them; repeat `spec:` for each id (`spec: a/b/c; spec: d/e/f`).
6. **Name the file `<Capability>Scenario` plus the runner's test suffix**, for example `PasswordResetScenarioTest`, so scenario tests stay apart from unit and integration tests. Unit and integration tests are named after the code they cover.
7. **Show the three phases.** Mark GIVEN, WHEN and THEN with comments or the framework's own blocks, so a reviewer can compare the THEN with the assertion.
8. **Assert the outcome the scenario's THEN names**, such as the status and body, or the stored state. Do not assert only that a mock was called.
9. <!-- test tools: test runner, database setup, how a test name reaches the report (for example the parameter id in pytest) -->
