# Specline

**A minimalist spec-driven development framework.**

Write the spec. Let your agent do the rest.

specline is spec-driven development with one durable artifact: the spec. There is no proposal, no design doc and no task list to keep in sync, because your agent can produce all of that on demand.

## Philosophy

- **The spec is the only thing worth keeping.** Plans are disposable. Regenerate them whenever the spec or the code changes.
- **Don't redo what the agent already does.** specline does not ship commands to explore, propose, implement or archive. It supplies the three things your agent can't: your standards, your spec, and a check that the tests exist.
- **Few files, small files.** Standards are short files split by concern and by side, and only the relevant ones are injected into a plan.
- **Specs describe the product, not a repository.** A spec never says "backend" or "frontend". Which repo does what is decided when a plan is generated.
- **Tests are the proof.** Every scenario has an id, and every id must be cited by a test. No separate eval format.
- **Plain and small.** Plain markdown, plain JSON, zero dependencies, offline. Few files and a short chain of commands.
- **Common words, no jargon.** Other frameworks coin names such as "constitution" (Spec Kit) or "steering" (Kiro) for what are essentially project rules and context. Specline says coding standards, architecture standards, spec and plan.

## The loop

Three verbs, in the order you use them:

```bash
specline new password-reset      # 1. write a spec: what must be true
specline plan password-reset     # 2. get a plan that follows your standards
specline verify password-reset   # 3. prove it is tested
```

```
spec  ->  plan (per repo, disposable)  ->  tests that cite the spec  ->  verify
```

`init` sets a repo up once, and `check` validates your files (fast enough for CI).

## Install

Requires Node.js 18 or newer. No dependencies.

```bash
npm install -g specline
```

Until it is published, run `npm link` in a clone of this repository.

## Quick start

```bash
specline init                    # scaffold specline/ and install the Claude Code skills
specline new password-reset      # create a starter spec, then fill in every TODO
specline check                   # validate it
specline plan password-reset     # writes plan.md; your agent follows it
# tell your agent: "Implement the plan specline/specs/password-reset/plan.md"
specline verify password-reset   # does every scenario have a test?
```

## Learn more

| Doc | Read it when |
|---|---|
| [Spec format](docs/spec-format.md) | you are writing your first spec |
| [Commands](docs/commands.md) | you need the details of a command, flag or exit code |
| [Skills](docs/skills.md) | you want your agent to run the loop for you |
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
