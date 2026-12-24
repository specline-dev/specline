# Spec format

A spec lives at `specline/specs/<capability>/spec.md`. Name the capability for a durable behavior in kebab-case (`password-reset`, not `add-search-endpoint`).

Use a spec when behavior is worth keeping as a shared, testable contract, especially for changes with several parts or meaningful edge cases. For a typo, formatting change, or small local edit with no lasting behavior contract, ask your agent directly instead.

```markdown
# Password Reset

## Purpose

Lets a user who forgot their password regain access to their account.

## Requirements

### Requirement: Link expiry
The system SHALL reject a password reset link that is older than 30 minutes.

#### Scenario: Expired link rejected
- **GIVEN** a reset link issued 31 minutes ago
- **WHEN** the user submits a new password with that link
- **THEN** the password is not changed and the user is told the link has expired

#### Scenario: Fresh link accepted
- **GIVEN** a reset link issued 5 minutes ago
- **WHEN** the user submits a new password with that link
- **THEN** the password is changed

### Requirement: Single use
The system SHALL invalidate a reset link after it has been used once.

#### Scenario: Reused link rejected
- **GIVEN** a reset link that was already used to change the password
- **WHEN** the user submits another new password with that link
- **THEN** the password is not changed
```

Write specs at the level of the product, not a repository.

The format is inspired by OpenSpec. It uses RFC 2119 wording (SHALL, MUST) for requirements and Given/When/Then for scenarios.

## Rules that always hold

Some requirements hold for every input, not just for an example. Write those as a scenario that starts with "any", next to the concrete ones:

```markdown
#### Scenario: Used link never works again
- **GIVEN** any reset link that was already used
- **WHEN** it is submitted again, any number of times
- **THEN** the password is not changed
```

It is an ordinary scenario with an ordinary id. Its test should try many inputs: with a property-based testing library if the repo has one (such as fast-check, Hypothesis, jqwik or proptest), otherwise with a parameterized test.

## Changing a spec

Edit the spec in place so it says only what is true now. Do not keep old versions, "superseded" notes or changelogs in it: `git log -p specline/specs/<capability>/spec.md` is the history, and `git blame` says when and why a requirement changed. Put the reason in the commit message.

## What `specline check` verifies

- each capability folder is kebab-case and has a `spec.md`
- each spec has a title, a `## Purpose`, and at least one requirement
- each requirement uses SHALL or MUST and has at least one scenario
- each scenario has a THEN step, and requirement names, and scenario names within a requirement, are unique (they form the scenario ids)
- a code repo has a standards folder, and a repo that points at a specs repo can find it
- every scenario of every spec is cited as `spec: <id>` in this repo's code or in the repos listed under `repos` in the specs repo's `config.json`, and no citation names a scenario that no longer exists (see [Commands](commands.md#check))

Warnings, which do not fail the check: a scenario with no WHEN or GIVEN step, leftover `TODO` placeholders, an empty `standards/` folder, a scenario that changed after the test citing it, and a `spec.md` newer than its `plan.md`.

## Scenario ids

Every scenario has an id, `<capability>/<requirement>/<scenario>`, with each part lowercased and hyphenated. For the example above: `password-reset/link-expiry/expired-link-rejected`. Its test should cite that id; `check` only confirms that the id is cited somewhere in this repo's code. See [Commands](commands.md#check).
