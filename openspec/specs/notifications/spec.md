# notifications Specification

## Purpose
The daily morning notification on the athlete's devices: what it says, when it is sent, and how it is turned on and off.

## Requirements

### Requirement: Morning notification
Once a day, at the set local time, the service SHALL send a notification to every device that has it turned on. It SHALL work whether or not sync is configured. A device SHALL get at most one a day, apart from tests.

#### Scenario: Daily send
- **WHEN** the time is 07:00 and two devices are turned on
- **THEN** at 07:00 each gets one notification, and no other until the next day

#### Scenario: Server starts late
- **WHEN** the service starts at 07:20 and today's 07:00 notification was not sent
- **THEN** it is sent then

#### Scenario: Server off all morning
- **WHEN** the service starts at 08:30 with the time 07:00
- **THEN** nothing is sent until the next day

#### Scenario: Push service fails once
- **WHEN** sending to one of two devices fails at 07:00
- **THEN** that device is tried again within the hour, and the other gets no second notification

### Requirement: Notification content
The notification SHALL show the readiness score with its level and the workouts planned for today with name and duration. Readiness SHALL be shown only when last night's sleep or HRV has arrived. What is missing SHALL be left out without a placeholder. With neither, nothing SHALL be sent.

#### Scenario: Both known
- **WHEN** readiness is 78 and "Easy run" of 45 min is planned
- **THEN** the notification reads "Readiness 78, Ready" and "Easy run, 45 min"

#### Scenario: Last night not synced
- **WHEN** today has no sleep and no HRV and "Easy run" is planned
- **THEN** the notification shows the run and no readiness, not the one computed from the night before

#### Scenario: Nothing planned
- **WHEN** readiness is 78 and nothing is planned
- **THEN** the notification shows only the readiness

#### Scenario: Workout done or skipped
- **WHEN** today's only workout is already done
- **THEN** it is not named

#### Scenario: Nothing to say
- **WHEN** last night's data is missing and nothing is planned
- **THEN** nothing is sent, unless data arrives within an hour after the set time

### Requirement: Opening the notification
Pressing the notification SHALL open the Today screen in the app.

#### Scenario: App closed
- **WHEN** the app is not open and the user presses the notification
- **THEN** the app opens on Today

#### Scenario: App open elsewhere
- **WHEN** the app is open on the Planner and the user presses the notification
- **THEN** that window shows Today

### Requirement: Notifications card
Settings SHALL show a "Notifications" card with a switch for this device, the time (07:00 by default, shared by all devices) and a button that sends a test. Permission SHALL be asked only when the user turns it on. Changes SHALL be saved without a Save button.

#### Scenario: Turn on
- **WHEN** the user turns the switch on and allows notifications
- **THEN** this device is on, also after a reload

#### Scenario: Turn off
- **WHEN** the user turns the switch off
- **THEN** this device gets no notification, and other devices still do

#### Scenario: Change the time
- **WHEN** at 09:00 the user changes the time from 07:00 to 06:30
- **THEN** nothing is sent today and the next one comes tomorrow at 06:30

#### Scenario: Send a test
- **WHEN** the user presses "Send a test"
- **THEN** only this device gets a notification with today's content, or a sentence that there is nothing for today

#### Scenario: Blocked
- **WHEN** notifications are blocked for the app in the system
- **THEN** the switch is off and the card says where to allow them

#### Scenario: Not installed on an iPhone
- **WHEN** Settings is open in the browser of an iPhone, not in the installed app
- **THEN** the card says to add the app to the Home Screen first, and has no switch

#### Scenario: Save fails
- **WHEN** saving fails
- **THEN** the card says "Could not save" and shows the last saved state

### Requirement: Lost devices
A device that its push service reports as gone SHALL be removed.

#### Scenario: App deleted from the phone
- **WHEN** the push service answers that the subscription no longer exists
- **THEN** the device is removed and not tried again

### Requirement: Private notifications
The content SHALL be encrypted for the device, so that the push service cannot read it. The service SHALL NOT send the user's name, email address or host to it, and SHALL NOT log the content, the device address or keys.

#### Scenario: Request to the push service
- **WHEN** a notification with "Easy run" is sent
- **THEN** the request holds neither that text nor any contact data of the user, and only the device's key can decrypt it

#### Scenario: Failed send in the log
- **WHEN** sending fails
- **THEN** the log names the push service's host and the status only
