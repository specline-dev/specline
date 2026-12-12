# Backend Testing Standards

1. **Test each scenario through the public interface.** A test for a spec scenario calls the real endpoint (for example with `MockMvc` or `@SpringBootTest`), not the service with its collaborators mocked. Set up the GIVEN, perform the WHEN, assert the THEN.
2. **Mock only the edges.** Fake the clock, outgoing email and third-party services. Never mock your own services, repositories or mappers.
3. **Use a real database.** Run against PostgreSQL with Testcontainers and the Flyway migrations, not an in-memory substitute.
4. **A unit test is enough when the rule lives in one function**, such as a calculation or a validation. Say so in the plan instead of writing an endpoint test for it.
5. **Cite the scenario.** Each test names its scenario id, `specline: <id>`, in `@DisplayName`.
