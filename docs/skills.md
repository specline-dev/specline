# Skills

`init` installs Claude Code skills into the repo's `.claude/skills/` (a specs-only repo gets only `specline-new`, so whoever owns the specs can write them there without a code repo; the plan and verify skills need standards, plans and tests, which only code repos have). Your agent follows the skill, and the skills use `specline check` for the mechanical facts. `init` never overwrites a skill file you changed; pass `--no-skills` to skip them.

Run a skill by typing its slash command, such as `/specline-plan password-reset`, which always runs it. Plain wording such as "Plan password-reset" usually works too, because your agent picks the skill that matches.

| Skill | What it does |
|---|---|
| `/specline-new` | Interviews you about the capability, writes the Purpose, requirements and scenarios, and runs `check` until the spec is clean. It stops there: planning stays a separate step. |
| `/specline-plan` | Reads the spec, this repo's standards and its code, and writes `plan.md`: steps (tests first, a full test run last), a scenario-to-test table, the scenarios not in this repo, and any deviations from the standards. It stops before any code. |
| `/specline-verify` | Runs `specline check`, then judges the work: it reads each cited test and the code and marks the scenario **verified**, **weak test** (cites it but doesn't assert the outcome) or **diverges**; runs the test suite; and checks the changed files against the standards. It reports **Must fix**, **Should fix** and **Suggestions** with `file:line`, and says "Ready" only if every applicable scenario is verified and the tests passed. It reports and changes nothing. |

To make them available in every project, copy the folders from `skills/` into `~/.claude/skills/`.
