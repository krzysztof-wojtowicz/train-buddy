# settings Specification

## Purpose

The Settings screen: sync and Garmin status, the thresholds the app computes with, athlete notes, the weather place, the calendar subscription and how to connect Claude.

## Requirements

### Requirement: Settings layout
Settings SHALL show its sections as shared cards under the "Settings" title: Sync, Athlete notes, Thresholds, Athlete, Weather, Notifications, Calendar and Claude. When the page content is at least 700 px wide they SHALL sit in rows: Sync beside Athlete notes, Thresholds across the full width, Athlete beside Weather, Notifications beside Calendar, both cards of a row equally wide and high, and Claude across the full width; below that in one column.

#### Scenario: Desktop columns
- **WHEN** Settings is opened on a 1280 px viewport
- **THEN** the Sync and Athlete notes cards are side by side with equal heights, and Thresholds is below them across both columns

#### Scenario: Phone column
- **WHEN** Settings is opened on a 390 px viewport
- **THEN** the cards are stacked as Sync, Athlete notes, Thresholds, Athlete, Weather, Notifications, Calendar, Claude, without horizontal scrolling

### Requirement: Thresholds card
A "Thresholds" card SHALL show, for Ride, Run and Swim, the values the app uses: FTP in W (Ride), LTHR in bpm, and threshold pace (min/km for Run, min/100 m for Swim), each with its zone bounds. Each zone bound chip SHALL be tinted in its zone's color, without a side bar. A family with no values SHALL be left out; a missing single value SHALL show a dash. The card SHALL say the values come from intervals.icu and offer no editing.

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

#### Scenario: Families aligned
- **WHEN** Ride, Run and Swim are shown on a 1512 px viewport
- **THEN** they are three columns whose thresholds and zone chips start at the same heights

#### Scenario: Thresholds on a phone
- **WHEN** the card is shown on a 402 px viewport
- **THEN** the families are stacked and every chip is fully visible

### Requirement: Claude card
Settings SHALL show a "Claude" card that says the app has an MCP server and what Claude can read and change. Opened at the public address, it SHALL give the public MCP address to add as a custom connector in Claude; opened on localhost, the command that adds the local address to Claude Code, saying that it works only on the machine the app runs on. Both SHALL have a copy button.

#### Scenario: Copy the command
- **WHEN** the app is open on localhost and the user presses Copy
- **THEN** the full `claude mcp add` command is on the clipboard and the card confirms it

#### Scenario: Copy the connector address
- **WHEN** the app is open at the public address and the user presses Copy
- **THEN** the public `/mcp` address is on the clipboard and the card says to add it as a custom connector in Claude

#### Scenario: Local only
- **WHEN** the app is opened on localhost
- **THEN** the card gives the localhost address and says that it works only on the machine the app runs on

### Requirement: Athlete profile
The service SHALL store the athlete's birth date and sex (male or female), both optional, as user data never changed by sync. A birth date in the future or more than 120 years ago SHALL be rejected. The values SHALL be used only for ratings and for the years of the week picker, and SHALL NOT be sent to any other service or given to Claude.

#### Scenario: Save the profile
- **WHEN** a client saves the birth date 1992-05-10 and male
- **THEN** reading the profile returns both

#### Scenario: Nothing saved
- **WHEN** no profile was saved
- **THEN** reading it returns empty values, not an error

#### Scenario: Birth date in the future
- **WHEN** a client saves a birth date of tomorrow
- **THEN** the service answers with a validation error and keeps the former profile

### Requirement: Athlete card
Settings SHALL show an "Athlete" card with the birth date and the sex, saved when changed, and one line saying that they are used to rate VO2 max and that the week picker starts there. The birth date SHALL be picked in the app's own date picker, which offers the year, the month and then the day.

#### Scenario: Set the birth date
- **WHEN** the user picks a birth date and a sex
- **THEN** both are saved without a Save button and still there after a reload

#### Scenario: Pick a year
- **WHEN** the user opens the picker without a birth date
- **THEN** it lists the years up to the current one, and days after today cannot be picked

#### Scenario: Save fails
- **WHEN** saving fails
- **THEN** the card says "Could not save" and shows the last saved value

### Requirement: Connection cards
The Calendar and Claude cards SHALL share one layout: a sentence on what the card is for, the address or command in a copy field with its copy action inside, the further action, and the conditions as short muted lines below. Long addresses SHALL NOT widen the card.

#### Scenario: Same layout
- **WHEN** both cards are shown
- **THEN** their copy fields look the same and start with the same distance from the title

#### Scenario: Long command on a phone
- **WHEN** the Claude card is shown on a 402 px viewport
- **THEN** the whole command can be scrolled inside its field, without a visible scrollbar, and the page does not scroll horizontally
