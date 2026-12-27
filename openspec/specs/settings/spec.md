# settings Specification

## Purpose

The Settings screen: sync and Garmin status, the thresholds the app computes with, athlete notes, the weather place, the calendar subscription and how to connect Claude.

## Requirements

### Requirement: Settings layout
Settings SHALL show its sections as shared cards under the "Settings" title: Sync, Athlete notes, Thresholds, Weather, Calendar and Claude. On a viewport at least 768 px wide the cards SHALL sit in two columns, Sync, Athlete notes and Weather on the left and Thresholds, Calendar and Claude on the right, below that in one.

#### Scenario: Desktop columns
- **WHEN** Settings is opened on a 1280 px viewport
- **THEN** the Sync and Thresholds cards are side by side and Athlete notes is directly below Sync

#### Scenario: Phone column
- **WHEN** Settings is opened on a 390 px viewport
- **THEN** the cards are stacked as Sync, Athlete notes, Weather, Thresholds, Calendar, Claude, without horizontal scrolling

### Requirement: Thresholds card
A "Thresholds" card SHALL show, for Ride, Run and Swim, the values the app uses: FTP in W (Ride), LTHR in bpm, and threshold pace (min/km for Run, min/100 m for Swim), each with its zone bounds. Each zone bound chip SHALL be tinted in its zone's color. A family with no values SHALL be left out; a missing single value SHALL show a dash. The card SHALL say the values come from intervals.icu and offer no editing.

#### Scenario: Ride thresholds
- **WHEN** the ride thresholds are FTP 265 W and LTHR 172 bpm with seven power zones
- **THEN** the Ride row shows "265 W" and "172 bpm" and the seven zone bounds in watts

#### Scenario: Run pace
- **WHEN** the run threshold pace is 4.08 m/s
- **THEN** the Run row shows "4:05 /km"

#### Scenario: Family without values
- **WHEN** swim has no FTP, LTHR, threshold pace or zones
- **THEN** no Swim row is shown

#### Scenario: Read-only
- **WHEN** the Thresholds card is shown
- **THEN** it says the values come from intervals.icu and has no input or edit action

#### Scenario: Thresholds unavailable
- **WHEN** the thresholds request fails
- **THEN** the card shows "Could not load thresholds" and the Sync card still works

#### Scenario: Zone chips in zone colors
- **WHEN** the Ride row shows seven power zone bounds
- **THEN** the first chip uses the zone 1 color and the seventh the zone 7 color

### Requirement: Claude card
Settings SHALL show a "Claude" card that says the app has an MCP server, gives its address and the command that adds it to Claude Code with a copy button, says what Claude can read and change, and that the server answers only on the machine it runs on.

#### Scenario: Copy the command
- **WHEN** the user presses Copy
- **THEN** the full `claude mcp add` command is on the clipboard and the card confirms it

#### Scenario: Local only
- **WHEN** the card is shown
- **THEN** it says that the address works only on the server itself
