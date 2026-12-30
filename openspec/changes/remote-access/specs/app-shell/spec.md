# app-shell Specification Delta

## ADDED Requirements

### Requirement: Signed-out indicator
When the login session has expired while the app is open, the shell SHALL say so and offer to sign in, instead of showing "offline". It SHALL NOT leave the page by itself, so unsaved input is not lost.

#### Scenario: Session expires
- **WHEN** requests are redirected to the login page
- **THEN** the shell shows "Signed out" with a sign-in button and no "offline" indicator

#### Scenario: Sign in again
- **WHEN** the user presses the button
- **THEN** the page is loaded again, which leads to the login and back to the app

### Requirement: Installable behind a login
The app SHALL be installable with its name and icon when its address needs a login.

#### Scenario: Manifest request
- **WHEN** a signed-in browser loads the manifest
- **THEN** it sends its cookies, so the login does not block it

#### Scenario: Install on an iPhone
- **WHEN** a signed-in user adds the app to the Home Screen
- **THEN** it has the runtime name and icon and opens without browser controls
