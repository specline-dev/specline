# Backend Testing Standards

1. **Cover specified behavior with tests.** For each scenario, cite an existing test that asserts its THEN. Strengthen an existing test when it nearly covers the outcome; add a focused test only when coverage is missing. Choose the lowest test level that can observe the outcome: use the real endpoint or public entry point when the scenario involves product behavior, and don't mock away behavior the spec requires.
2. **Mock only the edges.** Fake the clock, outgoing email and third-party services. Never mock your own services, repositories or mappers.
3. **Use a real database** where the scenario touches data, not an in-memory substitute.
4. **Cite scenarios in test names.** Add each relevant id as `spec: <id>` in a runner-reported display name, optionally followed by the scenario name. One test may cite several scenarios if it asserts each one; repeat `spec:` for every id (`spec: a/b/c; spec: d/e/f`). A scenario may be cited by several tests. Name test methods after the behavior (`expiredLinkRejected`, `test_expired_link_rejected`), or after the requirement for a parameterized test.
5. **Use the repository's normal test files and suites.** Don't create a separate suite or file just to hold spec citations. Keep test files named after the code or behavior they cover.
6. **Show the test phases.** Make the GIVEN and WHEN clear, then assert the THEN so a reviewer can compare the scenario with the test.
7. **Assert the observable outcome**, such as the status and body, or the stored state. Do not assert only that a mock was called.
8. <!-- test tools: test runner, full-suite command, database setup, how a test name reaches the report (for example the parameter id in pytest) -->
