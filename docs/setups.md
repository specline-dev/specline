# Setups

`init --setup` matches how your project is organized.

| Setup | Use it for | Scaffolds |
|---|---|---|
| `monorepo` (default) | backend and frontend in one repo | `standards/backend/`, `standards/frontend/`, `standards/shared.md` |
| `specs` | the specs repo of a two-repo project | `config.json` only |
| `backend` | the backend repo of a two-repo project | `standards/backend/` and `config.json` |
| `frontend` | the frontend repo of a two-repo project | `standards/frontend/` and `config.json` |

No setup scaffolds a spec. Create specs with `specline new`.

## Monorepo

One `specline/` holds the specs and both sides' standards. `plan` covers all sides by default; pass `--side backend` or `--side frontend` to plan one.

## Two repos: a separate specs repo (recommended)

A spec says what the product must do, so it belongs to neither repo. Keep all specs in their own repo, and point each code repo at it:

```bash
# specs repo (for example acme-specs)
specline init --setup specs
specline new password-reset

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

Run `plan` and `verify` from a code repo. Both read the spec from the specs repo and everything else from the code repo. `new` run from a code repo creates the spec in the specs repo. Use a relative path in `--specs` so the config works on every machine, as long as the repos are checked out side by side.

## Working across repos

The project directory argument lets you run specline from one repo against another, for example from a backend session:

```bash
specline plan password-reset ../acme-web
```

This writes `plan.md` into the other repo, and the prompt names its full path. The agent that follows it must be allowed to read and write that repo (in Claude Code, add the directory to the session).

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
      plan.md                this repo's plan, generated from the spec
```

`config.json` keys: `side` (which standards folder this repo implements), `specs` (path to the specs repo), `role` (`"specs"` for a specs-only repo).
