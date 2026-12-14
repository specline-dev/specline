# Specline

**A minimalist spec-driven development framework.**

Write the spec. Let your agent do the rest.

Specline is spec-driven development with one durable artifact: the spec. There is no proposal, no design doc and no task list to keep in sync, because your agent can produce all of that on demand.

## Philosophy

- **The spec is the only thing worth keeping.** The spec says *what* must be true. The plan is an implementation plan that tells your agent *how* to build it in this repo, following your standards. Plans are disposable: have your agent rewrite them whenever the spec or the code changes.
- **Don't redo what the agent already does.** Specline does not ship commands to explore, propose or archive, and its only commands are `init` and `check`: the rest are skills your agent follows. It supplies the three things your agent can't: **your standards**, **your spec**, and **a way to verify the spec was implemented**.
- **Few files, small files.** Standards are short files split by concern and by area (backend, frontend), and a plan reads only the relevant ones.
- **Specs describe the product, not a repository.** A spec never says "backend" or "frontend". Which repo does what is decided when a plan is written.
- **Trace scenarios to tests.** Every scenario has an id that its test should cite. `specline check` finds those references in source files; it does not judge or run the tests. No separate eval format. These scenario tests sit alongside your normal unit and integration tests, which you keep writing; they do not replace them.
- **Git is the history.** Edit a spec in place so it says only what is true now. There are no archive folders, change proposals or "superseded" markers: `git log` and `git blame` say what changed and why.
- **Plain and small.** Plain markdown, plain JSON, zero dependencies, offline. Few files and a short chain of commands.
- **Common words, no jargon.** Other frameworks coin names such as "constitution" (Spec Kit) or "steering" (Kiro) for what are essentially project rules and context. Specline says coding standards, architecture standards, spec, plan and tests.

## Workflow

You ask your agent, and the skills that `specline init` installs do the work:

| Type | Or say | What you get |
|---|---|---|
| `/specline-new password reset` | "Write a spec for password reset" | the spec: what must be true |
| `/specline-plan password-reset` | "Plan password-reset" | an implementation plan: how your agent builds the spec, following your standards |
| `/specline-implement password-reset` | "Implement password-reset" | a failing test for each scenario, then the code that makes it pass |
| `/specline-verify password-reset` | "Verify password-reset" | a review of the implementation and test results |

A slash command always runs that skill. Plain wording usually works too, because your agent picks the skill that matches. specline works with Claude Code, Cursor, Codex CLI and Gemini CLI: Codex invokes a skill as `$specline-new` instead of `/specline-new`, and Gemini CLI has no slash command, so ask in plain words. See [Skills](docs/skills.md).

```
spec (what)  ->  implementation plan (how, per repo, disposable)  ->  scenario tests that cite the spec (failing)  ->  implement until they pass  ->  verify
```

The CLI has two commands. `init` sets a repo up (run it again after upgrading specline to update the skills), and `check` validates your files and checks scenario coverage (fast enough for CI).

## When to use Specline

Use Specline when a change has observable behavior worth keeping as a shared, testable contract, especially when it spans several parts of a product or has meaningful edge cases. For a typo, formatting change, or small local edit with no lasting behavior contract, ask your agent directly instead of creating a spec for it.

## Install

Requires Node.js 18 or newer and git. No dependencies.

```bash
npm install -g github:specline-dev/specline#v0.2.0
```

Use the [latest release](https://github.com/specline-dev/specline/releases) tag. To try it without installing: `npx github:specline-dev/specline#v0.2.0 init`. To upgrade, install the new tag, then run `specline init` again in each repo, with the same `--setup`, to update the skills.

## Quick start

Run these in your project, with your agent (Claude Code, Cursor, Codex CLI or Gemini CLI) open in the same folder. Each step shows the slash command, which always runs the skill, and the plain wording that usually works too.

1. **Set up the repo, once.**

   ```bash
   specline init
   ```

   This creates `specline/standards/` and installs the skills into `.claude/skills/` (Claude Code) and `.agents/skills/` (Cursor, Codex, Gemini CLI). The default setup is a monorepo. For separate backend, frontend and specs repos, see [Setups](docs/setups.md).

2. **Edit your standards.** Open the files in `specline/standards/` and fill in your stack and conventions. Delete what does not apply. Every plan must follow them.

3. **Write the spec.**

   Already have a feature in production? Start there for the easiest first run: ask your agent, *Write a spec for the current behavior of password reset.* The skill reads the code and tests, drafts the behavior, and lists the evidence behind each scenario. It raises suspected bugs as questions for you to decide.

   Type:

   ```
   /specline-new password reset
   ```

   Or tell your agent: *Write a spec for password reset*

   For new behavior, the `specline-new` skill asks what it needs and writes `specline/specs/password-reset/spec.md`, then checks its format. In a code repo, missing scenario citations are expected until tests cite them. Read the spec and fix anything wrong: it is the one artifact you keep.

   You can also use this path to document current behavior before adopting the full spec-plan-implement workflow. Anything that looks like a bug comes back as a question, not a requirement.

4. **Plan it.**

   Type:

   ```
   /specline-plan password-reset
   ```

   Or tell your agent: *Plan password-reset*

   The `specline-plan` skill reads the spec, your standards and your code, and generates `specline/specs/password-reset/plan.md`. This is the implementation plan: the ordered steps and files your agent will follow to implement the spec in this repo. Read it, especially any Deviations from your standards. A plan is disposable: ask for a new one when the spec or the code changes.

5. **Implement it.**

   ```
   /specline-implement password-reset
   ```

   Or tell your agent: *Implement password-reset*

   The `specline-implement` skill first writes a scenario test for each scenario, from the spec and not from the code, in its own file such as `PasswordResetScenarioTest`. Each test is named `spec: <id> - <scenario name>`. It runs them and confirms each one fails on its assertion, so a test that would pass anyway is caught before any code exists. Then it follows the plan step by step until the tests pass, and runs the full test suite and `specline check --results`.

   Scenario tests prove that the product does what the spec says, through its public interface. **Keep writing your normal unit and integration tests too.** They cover internals, edge cases and regressions that the spec does not describe, need no `spec:` citation, and are what pinpoint a bug when a scenario test fails. When a scenario's rule lives in a single function, a unit test that cites the scenario is enough.

6. **Check it.**

   ```bash
   specline check
   ```

   This validates the specs and confirms that every scenario is cited in your code as `spec: <id>`, normally in a test. It also warns when a spec changed after its plan was written, so you know to ask for a new plan. It is fast and offline, so it also suits CI. It warns when no assertion follows a citation. It does not run your tests, but `specline check --results <report folder>` reads your JUnit XML test reports and fails on a scenario whose test failed. It does not determine whether a test is meaningful. Check your test suite separately, either yourself or through the verify skill in the next step.

7. **Verify it.**

   Type:

   ```
   /specline-verify password-reset
   ```

   Or tell your agent: *Verify password-reset*

   The `specline-verify` skill inspects each file with a scenario citation, confirms that a meaningful test covers it, reads the code, runs the test suite and checks the changes against your standards. It reports what to fix, including behavior in the code that the spec does not describe, and says "Verified" only when every scenario is verified and the tests pass.

## Learn more

| Doc | Read it when |
|---|---|
| [Spec format](docs/spec-format.md) | you are writing your first spec |
| [Commands](docs/commands.md) | you need the details of a command, flag or exit code |
| [Skills](docs/skills.md) | you want your agent to run the workflow for you |
| [Setups](docs/setups.md) | you choose a setup: specs in their own repo, specs inside a code repo, or one repo with both backend and frontend |

## Development

```bash
npm test                          # node --test, no dependencies
node src/cli.js init some-dir     # try the CLI from source
```

## Acknowledgements

The spec format is inspired by [OpenSpec](https://github.com/Fission-AI/OpenSpec), and builds on RFC 2119 requirement wording and Gherkin-style scenarios.

## License

MIT
