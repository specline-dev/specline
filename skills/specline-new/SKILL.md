---
name: specline-new
description: Create a new specline spec for a capability. Use when the user wants to write, add or draft a spec, requirements or scenarios for a feature in a project that has a specline/ folder, or says "specline new". Interviews the user, writes the spec, reviews it for ambiguity and gaps, and validates it with "specline check". Also use to review an existing spec. Does not plan or write code.
---

# Create a specline spec

Turn the user's idea into a complete, valid `specline/specs/<capability>/spec.md`.

**Planning boundary:** this skill writes one spec file and nothing else. Do not generate a plan, write code, or edit other specs. When the spec is done, stop and tell the user the next step is to ask the agent to plan it (the `specline-plan` skill), from each code repo that implements it.

## Steps

1. **Check the project.** Confirm a `specline/` folder exists. If it is missing, tell the user to run `specline init` and stop. `specline/config.json` is optional and usually absent: without it, specs are local. Look at the listing of `specline/` to see whether it exists: never `cat` or `ls` the file by name, because a missing file makes the command fail. Read it only if the listing shows it. If it has a `specs` path, the spec will be created in that specs repo; say so. If the `specs/` folder is missing (for example after a git clone, since git does not keep empty folders), create it; do not treat its absence as an error.

2. **Understand the request.** If the user has not said what the capability does, ask. Ask only about things that change the requirements: who uses it, what the observable behavior is, what is out of scope, and error cases. Make a sensible assumption for anything minor and say so.

   **Existing code.** If the user wants to document behavior that already exists ("spec what we have", a capability already built), read the code and its tests first, and draft from what the code does. Describe only behavior you can point to in the code or in a test; never infer intent from names alone. Write product-level requirements and scenarios, with no file or class names. Do not put code locations in the spec: give them in your report, as a list of each scenario with the code and any existing test that backs it, and mark behavior that looks accidental or buggy as a question for the user instead of a requirement. The spec says what the product does now; the user decides what it should do.

3. **Choose the name.** Name the durable behavior in kebab-case (`password-reset`, not `add-search-endpoint`). List the existing specs first. If one covers the same behavior, read it and offer to extend it instead of creating a near-duplicate.

4. **Create the file.** Write `specline/specs/<capability>/spec.md`, or `<specs path>/specline/specs/<capability>/spec.md` when `specline/config.json` has a `specs` path. Start from this shape, and stop if the file already exists:

   ```markdown
   # <Title>

   ## Purpose

   <one or two sentences on what this capability is for>

   ## Requirements

   ### Requirement: <name>
   The system SHALL <one specific, observable behavior>.

   #### Scenario: <name>
   - **GIVEN** <starting state, optional>
   - **WHEN** <the trigger>
   - **THEN** <the observable outcome>
   ```

5. **Fill it in.**
   - **Purpose:** one or two sentences on what the capability is for.
   - **Requirements:** one behavior each, phrased with SHALL or MUST. Keep each short; put examples and edge cases in scenarios.
   - **Scenarios:** each has a WHEN (or GIVEN) and a THEN that a test can check. Include the error and boundary cases, not just the happy path. Scenario names must be unique within a requirement, and so must requirement names, because they form the test ids.
   - **Rules that always hold.** When a requirement must hold for every input or in any order ("a link never works twice", "the total never goes below zero"), add one scenario that says so, next to the concrete examples: start it with "any" and state what stays true. For example: GIVEN any reset link that was already used, WHEN it is submitted again, any number of times, THEN the password is not changed. Name the limits of "any" when there are some ("any amount from 0.01 to 10,000"). Do this only for a rule the user stated or confirmed, and keep the examples: they are easier to review.
   - **Write at the product level.** A spec is independent of repositories: describe what users and clients observe, not whether the backend or the frontend implements it. Do not name classes, libraries, endpoints' implementation or UI components unless they are part of the required behavior. Which repo implements which scenario is decided later, when each repo plans it.

6. **Review the draft.** Reread it as a skeptic and look for ambiguous words with no measurable meaning ("quickly", "valid", "appropriate"), THEN steps a test cannot observe, requirements that conflict with each other or with another spec, and requirements with no failure scenario. Check which of these concerns matter for this capability: who is allowed to act; invalid and boundary inputs; retries, timeouts or duplicate requests; concurrent actions or ordering; data privacy and retention; accessibility for user-facing flows; compatibility, migration or rollout. Use the feature and code to choose relevant concerns. Do not ask the user a generic checklist: ask only about an unknown whose answer could change a requirement, and group related questions into one short follow-up. Make a reasonable assumption for minor details and state it.

   Ask each question as a concrete case with two possible outcomes, not as an open question: "A link is used exactly 30 minutes after it was issued. Is it accepted or rejected?", not "What does expired mean?". Let the user answer something else. Once answered, make the requirement's wording precise, and add the case as a scenario when a test should pin it down.

   Fix what the conversation already answers and ask the user about the rest. Keep findings in the conversation or edit the spec directly; do not write a checklist or review file.

7. **Validate.** Run `specline check`. Fix every error, and every warning about the spec itself. In a code repo, missing citation or `testedIn` coverage errors for the new spec are expected until it is implemented; they are not spec-format errors.

8. **Report.** Give the path, the requirement count, the scenario count, and any assumptions you made. Tell the user to review the spec, then ask the agent to plan it from each code repo. For a spec of existing behavior, tell them the plan will cite the existing tests rather than write new ones.

## Guardrails

- To review a spec that already exists, run only step 6 on it: report the findings and, if the user agrees, edit the spec in place.
- Never overwrite an existing spec to create a new one. To change a requirement, edit it in place and do not keep old versions, "superseded" notes or dated changelogs in the spec: git history is the record, and the spec says only what is true now.
- Do not invent requirements the user did not ask for. If something seems missing, ask or list it as a question.
- If the user's request contains several unrelated behaviors, propose splitting them into separate specs.
