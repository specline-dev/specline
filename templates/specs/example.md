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
