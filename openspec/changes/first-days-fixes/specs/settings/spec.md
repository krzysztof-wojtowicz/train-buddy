# Spec Delta

## MODIFIED Requirements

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
