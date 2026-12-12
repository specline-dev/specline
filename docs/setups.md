# Setups

`init --setup` matches how your project is organized.

| Setup | Use it for | Scaffolds |
|---|---|---|
| `monorepo` (default) | backend and frontend in one repo | `standards/backend/`, `standards/frontend/`, `standards/shared.md` |
| `specs` | the specs repo of a two-repo project | `config.json` only |
| `backend` | the backend repo of a two-repo project | `standards/backend/` and `config.json` |
| `frontend` | the frontend repo of a two-repo project | `standards/frontend/` and `config.json` |

No setup scaffolds a spec. Ask your agent to write one (the `specline-new` skill).

## Monorepo

One `specline/` holds the specs and both sides' standards. A plan covers all sides by default; set `"side"` in `specline/config.json`, or ask the agent to plan one side, to narrow it.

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
{ "side": "backend", "specs": "../acme-specs" }
```

| Artifact | Home |
|---|---|
| Specs | the specs repo |
| Standards | each code repo, for its own side |
| Plans (`specline/specs/<capability>/plan.md`) | each code repo |
| Tests, which cite scenario ids | each code repo |

Plan and verify from a code repo. Both read the spec from the specs repo and everything else from the code repo. A spec written from a code repo is created in the specs repo. Use a relative path in `--specs` so the config works on every machine, as long as the repos are checked out side by side.

## Working across repos

`check` accepts another repo's directory, for example `specline check ../acme-web` from a backend session. An agent that plans or writes code in another repo must be allowed to read and write it (in Claude Code, add the directory to the session).

## Layout

```
.claude/skills/
  specline-new/SKILL.md      installed by init
  specline-plan/SKILL.md     installed by init (code repos)
  specline-verify/SKILL.md   installed by init (code repos)
specline/
  config.json                optional: { "side", "specs", "role" }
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

`config.json` keys: `side` (which standards folder this repo implements), `specs` (path to the specs repo), `role` (`"specs"` for a specs-only repo).
