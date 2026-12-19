# app-shell Specification

## Purpose

Defines the train-buddy web UI shell: language, visual theme, top-level navigation and installability. Feature screens plug into it.

## Requirements

### Requirement: English user interface
All user-facing text in the UI SHALL be in English. Dates, numbers and units SHALL use metric units and ISO-like week semantics (weeks start on Monday).

#### Scenario: Week starts on Monday
- **WHEN** any UI element renders a week
- **THEN** the week begins on Monday and ends on Sunday

#### Scenario: Metric units
- **WHEN** distances, speeds or elevations are displayed
- **THEN** they use kilometers or meters, km/h or min/km, and meters respectively

### Requirement: Dark theme
The UI SHALL use a dark color theme by default, based on a single shared set of design tokens (colors, spacing, typography). Text and interactive elements SHALL meet WCAG AA contrast against their backgrounds.

#### Scenario: Default appearance
- **WHEN** the app is opened for the first time
- **THEN** it renders with the dark theme

#### Scenario: Contrast
- **WHEN** body text is rendered on the base background
- **THEN** its contrast ratio is at least 4.5:1

### Requirement: Top-level navigation
The shell SHALL provide persistent navigation to Dashboard, Activities, Planner and Settings. Each destination SHALL have its own URL. Destinations not yet implemented SHALL show a minimal placeholder.

#### Scenario: Navigate between sections
- **WHEN** the user selects Activities in the navigation
- **THEN** the URL changes to the Activities route, its view is shown and the navigation marks it as active

#### Scenario: Reload keeps location
- **WHEN** the user reloads the browser on the Planner route
- **THEN** the Planner view is shown again

### Requirement: Responsive layout
The shell SHALL be usable on phone screens (from 360 px width) and on desktop. Navigation SHALL adapt to the screen size, e.g. a bottom bar on mobile and a sidebar on desktop.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a 390 px wide viewport
- **THEN** all navigation destinations are reachable without horizontal scrolling

### Requirement: Installable web app
The UI SHALL be installable as a Progressive Web App, with a manifest, icons and a dark theme color. When installed it SHALL open in standalone mode.

#### Scenario: Add to home screen
- **WHEN** the user installs the app from a mobile browser over HTTPS
- **THEN** it appears on the home screen with the train-buddy icon and opens without browser chrome

### Requirement: Backend connectivity indicator
The shell SHALL show an unobtrusive indicator when the backend cannot be reached, for example when the VPN is disconnected.

#### Scenario: Backend unreachable
- **WHEN** API requests fail because the server is unreachable
- **THEN** the shell shows an "offline" indicator, which disappears once the backend responds again
