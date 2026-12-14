# Setups

`init --setup` matches how your project is organized.

| Setup | Use it for | Scaffolds |
|---|---|---|
| `monorepo` (default) | backend and frontend in one repo | `standards/backend/`, `standards/frontend/`, `standards/shared.md` |
| `specs` | the specs repo of a two-repo project | `config.json`, an empty `specs/` folder, and the `specline-new` skill |
| `backend` | the backend repo of a two-repo project | `standards/backend/` and `config.json` |
| `frontend` | the frontend repo of a two-repo project | `standards/frontend/` and `config.json` |

Every setup creates an empty `specline/specs/` folder (except a code repo set up with `--specs`, whose specs live in another repo), and none scaffolds a spec. Ask your agent to write one (the `specline-new` skill).

## Monorepo

One `specline/` holds the specs and both the backend and frontend standards. A plan covers both by default; ask your agent to plan just one to narrow it.

## Two repos: a separate specs repo (recommended)

A spec says what the product must do, so it belongs to neither repo. Keep all specs in their own repo, and point each code repo at it:

```bash
# specs repo (for example acme-specs)
specline init --setup specs
# then ask your agent: "Write a spec for password reset"

# backend repo and client repo, checked out next to the specs repo
specline init --setup backend  --specs ../acme-specs
specline init --setup frontend --specs ../acme-specs
```

Each code repo's `specline/config.json` then says where the specs are:

```json
{ "specs": "../acme-specs" }
```

The specs repo's `specline/config.json` lists the code repos, so `check` can find the tests for every scenario wherever they are:

```json
{ "role": "specs", "repos": ["../acme-backend", "../acme-frontend"] }
```

| Artifact | Home |
|---|---|
| Specs | the specs repo |
| Standards | each code repo, for its own part (backend or frontend) |
| Plans (`specline/specs/<capability>/plan.md`), disposable | each code repo |
| Tests, which cite scenario ids | each code repo |

**What the `specs` setup is for.** It prepares a folder that you have already created (and put under git) to be the specs repo: an empty `specs/` folder, a `config.json` with `{ "role": "specs" }`, and the `specline-new` skill. It does not create the repository itself, and it adds no standards, because a specs repo has none. In a specs-only repo, `check` validates the spec format, and scans for tests only in the code repos you list under `repos`. It never looks for plans.

**Why the specs repo has `specline-new`.** Specs can be written from a code repo too, since the skill there creates the file in the specs repo. But whoever owns the specs, such as a product owner, can then also open the specs repo alone and write or revise specs with the same guided interview and `check`, with no code repo checked out. The plan and verify skills are only installed in code repos, because only code repos have standards, plans and tests. If you never write specs from the specs repo, run `init --no-skills` there.

Plan and verify from a code repo. Both read the spec from the specs repo and everything else from the code repo. A spec written from a code repo is created in the specs repo. Use a relative path in `--specs` so the config works on every machine, as long as the repos are checked out side by side.

## Working across repos

`check` accepts another repo's directory, for example `specline check ../acme-web` from a backend session. An agent that plans or writes code in another repo must be allowed to read and write it (for example, in Claude Code add the directory to the session).

## Layout

```
.claude/skills/                 Claude Code
.agents/skills/                Cursor, Codex CLI, Gemini CLI (the same files)
  specline-new/SKILL.md        installed by init
  specline-plan/SKILL.md       installed by init (code repos)
  specline-implement/SKILL.md  installed by init (code repos)
  specline-verify/SKILL.md     installed by init (code repos)
specline/
  config.json                optional: { "specs", "role", "repos" }
  standards/                 rules every plan must follow (code repos only)
    backend/
      coding.md              stack, style, data
      architecture.md        structure, boundaries, external systems
      database.md            migrations, schema, queries
      testing.md             how scenarios are tested, what to mock
    frontend/
      coding.md              components, state, style, testing
      architecture.md        structure, data layer, boundaries
    shared.md                monorepo only: API contract, error format, terms
    <any-name>.md            add your own anywhere, e.g. security.md
  specs/
    <capability>/            one folder per capability, kebab-case
      spec.md                requirements and scenarios (in the specs repo)
      plan.md                this repo's plan, written by your agent from the spec
```

`config.json` keys: `specs` (path to the specs repo), `role` (`"specs"` for a specs-only repo), `repos` (in the specs repo: code repos whose tests `check` scans, as paths relative to the specs repo), and optional `testedIn` (in the specs repo: scenario ids mapped to the repos that must each cite them; those repos must also be in `repos`). `init` writes the file only when it needs one.
