# Skills

`init` installs the skills twice, as identical copies: into `.claude/skills/` for Claude Code, and into `.agents/skills/` for Cursor, Codex CLI and Gemini CLI (a specs-only repo gets only `specline-new`, so whoever owns the specs can write them there without a code repo; the plan, implement and verify skills need standards, plans and tests, which only code repos have). Your agent follows the skill, and the skills use `specline check` for the mechanical facts. The skills are part of specline, not files you maintain: every `init` replaces them with the installed version's, so after upgrading specline run `specline init` again (with the same `--setup`) to update them. Put project-specific rules in `specline/standards/`, which `init` never overwrites; if you did edit a skill, `git diff` shows what was replaced. Pass `--no-skills` to skip them.

Run a skill by naming it. Plain wording such as "Plan password-reset" usually works in every tool, because your agent picks the skill that matches. To run one explicitly:

| Tool | Folder it reads | Run a skill |
|---|---|---|
| Claude Code | `.claude/skills/` | `/specline-plan password-reset` |
| Cursor | `.agents/skills/` | `/specline-plan password-reset` |
| Codex CLI | `.agents/skills/` | `$specline-plan password-reset` |
| Gemini CLI | `.agents/skills/` | no slash command: ask in plain words, and approve the skill when it asks. Project skills load only in a trusted folder |

These folders and commands come from community guides, not from each tool's official documentation, and the tools change quickly. If a skill is not found, check your tool's documentation for where it looks for project skills, and copy the folders from `skills/` there.

| Skill | What it does |
|---|---|
| `/specline-new` | Interviews you about the capability, writes the Purpose, requirements and scenarios, and checks the spec format. In a code repo, missing scenario citations are expected until tests cite them. For an existing capability, it drafts the spec from code and tests, and tells you which code and tests back each scenario. It stops there: planning stays a separate step. |
| `/specline-plan` | Reads the spec, this repo's standards and its code, and writes `plan.md`: the implementation steps, the scenarios this repo implements, the scenarios not in this repo, and any deviations from the standards. It stops before any code. |
| `/specline-implement` | First writes a test for each scenario from the spec (not from the code), named `spec: <id> - <scenario name>` with GIVEN/WHEN/THEN marked, and confirms each one fails on its assertion. Then it follows `plan.md` step by step until they pass, without loosening a test to fit the code. It runs the full test suite and `specline check --results`, never edits the spec or the plan, and stops and reports instead of deviating from the plan or the standards. |
| `/specline-verify` | Runs `specline check`, then inspects each cited source file to confirm there is a meaningful test for the scenario, and judges the code against it as **verified**, **weak test** (doesn't assert the outcome) or **diverges**; runs the test suite; checks the changed files against the standards, and flags behavior added to the code that the spec does not describe. It reports **Must fix**, **Should fix** and **Suggestions** with `file:line`, and says "Verified" only if every applicable scenario is verified and the tests passed. It reports and changes nothing. |

To make them available in every project, copy the folders from `skills/` into your tool's user-level skills folder, such as `~/.claude/skills/` for Claude Code.
