# Spec Delta

## ADDED Requirements

### Requirement: Product name
The UI SHALL call the product "runtime", in lower case, wherever it shows its name, including the page title, the install name and a notification that arrives without a title.

#### Scenario: Page title
- **WHEN** any page is open
- **THEN** the browser tab is titled "runtime" and shows the runtime icon

#### Scenario: Notification without a title
- **WHEN** a notification arrives whose content cannot be read
- **THEN** it is shown with the title "runtime"

#### Scenario: Command for Claude
- **WHEN** the user opens the Claude card in Settings
- **THEN** the command adds the server under the name `runtime`

## MODIFIED Requirements

### Requirement: Installable web app
The UI SHALL be an installable PWA (manifest, icons, dark theme color) that opens in standalone mode.

#### Scenario: Add to home screen
- **WHEN** the user installs the app from a mobile browser over HTTPS
- **THEN** it appears on the home screen as "runtime" with the runtime icon and opens without browser chrome

#### Scenario: Masked icon
- **WHEN** a platform crops the icon to a circle
- **THEN** the whole mark stays visible
