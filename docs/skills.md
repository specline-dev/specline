# Skills

`init` installs Claude Code skills into the repo's `.claude/skills/` (a specs-only repo gets only `specline-new`). A skill runs the [commands](commands.md) for you: your agent follows the skill, and the skill calls `specline`. It never overwrites a file you changed; pass `--no-skills` to skip them.

| Skill | What it does |
|---|---|
| `specline-new` | Interviews you about the capability, runs `specline new`, writes the Purpose, requirements and scenarios, and runs `check` until the spec is clean. It stops there: planning stays a separate step. |
| `specline-plan` | Runs `specline plan`, follows the prompt it wrote (standards, project tree, spec), and replaces `plan.md` with the plan. It stops before any code. |
| `specline-verify` | Runs `specline verify`, then judges the work: it reads each cited test and the code and marks the scenario **verified**, **weak test** (cites it but doesn't assert the outcome) or **diverges**; runs the test suite; and checks the changed files against the standards. It reports **Must fix**, **Should fix** and **Suggestions** with `file:line`, and says "Ready" only if every applicable scenario is verified and the tests passed. It reports and changes nothing. |

To make them available in every project, copy the folders from `skills/` into `~/.claude/skills/`.
