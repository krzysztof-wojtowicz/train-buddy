# mcp-server Specification

## Purpose

Lets an MCP client such as Claude read the athlete's training context and, after the user agrees in the conversation, plan and adapt training in the app.

## Requirements

### Requirement: MCP endpoint
The service SHALL offer an MCP server over streamable HTTP at `/mcp`, in the same process as the API. It SHALL work whether or not intervals.icu is configured.

#### Scenario: Connect and list tools
- **WHEN** an MCP client connects to `/mcp` and lists the tools
- **THEN** it gets every read, write and push tool with a description and an input schema

#### Scenario: Path without a trailing slash
- **WHEN** a client posts an MCP request to `/mcp`
- **THEN** it is answered by the MCP server, without a redirect or the frontend page

#### Scenario: Sync not configured
- **WHEN** no intervals.icu credentials are set and a client asks for the training context
- **THEN** it gets the context, which says that sync is not configured

### Requirement: Accepted hosts and origins
The MCP endpoint SHALL accept requests addressed to localhost and, when remote access is configured, to the public host. It SHALL refuse any other host and requests from a foreign web origin.

#### Scenario: Foreign host
- **WHEN** a request to `/mcp` carries the host `evil.example`
- **THEN** it is refused and no tool runs

#### Scenario: Foreign origin
- **WHEN** a web page from another origin posts a tool call to `/mcp`
- **THEN** it is refused and no tool runs

#### Scenario: Public host
- **WHEN** an MCP client with a valid Access token connects to `/mcp` under the public host
- **THEN** it gets the same tools as a local client

### Requirement: Tool hints
Read tools SHALL be marked as read-only and write tools as not read-only, so a client can allow reading and still ask before writing. The push tool SHALL also be marked as reaching an external service.

#### Scenario: Read-only marks
- **WHEN** a client lists the tools
- **THEN** exactly the read tools are marked read-only and only the push tool is marked as reaching an external service

### Requirement: Working guidance
The server SHALL give the client instructions to: read the training context first; preview workout changes and show the proposal; save only after the user agrees; give sports without structure one step with a time and intensity so they carry load; push only when the user asks; and say after saving when a week is not pushed.

#### Scenario: Instructions delivered
- **WHEN** a client connects
- **THEN** it receives instructions covering each of those rules

#### Scenario: Step types explained
- **WHEN** a client connects
- **THEN** the instructions say that an easy continuous session is one warm-up step and any other continuous session one interval step, and name no other type for them

### Requirement: Today on the server
Tools SHALL use the server's local date as today, and the training context SHALL state that date and its weekday.

#### Scenario: Shortly after midnight
- **WHEN** the server's local time is 2026-12-29 00:30 and a client asks for the training context
- **THEN** today is 2026-12-29, a Tuesday

### Requirement: Training context
One read tool SHALL return what planning needs: today, last sync time, fitness, fatigue and form with their 28-day change, recovery, the athlete notes, active goals with progress, events from today on, the sports, totals of the last 6 completed weeks (planned and done time and load, focus), and the current and next week in full.

#### Scenario: Context for planning
- **WHEN** a client asks for the context with a next week of focus "Build", an A race in 12 weeks and an active FTP goal
- **THEN** the answer holds that focus, the race with its date and priority, and the goal with its progress

#### Scenario: Empty app
- **WHEN** there are no activities, plans, events, goals or notes
- **THEN** the answer is valid, with empty lists and no error

### Requirement: Read weeks
A read tool SHALL return 1 to 12 weeks from a Monday. Each week SHALL carry its plan, push state and planned and done totals, and each day its fitness, fatigue and form, its check-in when there is one, its workouts (ID, steps, estimated time and load, status, matched activity) and its unplanned activities.

#### Scenario: Today's workout
- **WHEN** today has a run with a warm-up, 5 repeats and a cool-down
- **THEN** its week lists it on today's date with its note, every step and target, and its estimated time and load

#### Scenario: Not a Monday
- **WHEN** a client asks for weeks from a Tuesday
- **THEN** it gets a tool error saying the week must start on a Monday

#### Scenario: Check-in on a day
- **WHEN** Wednesday has a check-in with soreness 4 and the note "Heavy legs"
- **THEN** Wednesday's entry holds both, and a day without a check-in holds none

### Requirement: Read the season
A read tool SHALL return 1 to 53 weeks from a Monday in short form: for each week its focus, target time, and planned and done time and load, plus the events overlapping the range.

#### Scenario: Weeks before a race
- **WHEN** a client asks for 14 weeks with an A race in the last one
- **THEN** it gets 14 week entries and that race

### Requirement: Read activities
Read tools SHALL list the visible activities of a date range of up to 366 days, optionally of one sport, with time, distance, load, average heart rate, RPE, feel and comment, and SHALL return one activity in detail with its zones, laps, feedback and plan comparison. Raw recordings SHALL NOT be returned.

#### Scenario: Yesterday's activity with feedback
- **WHEN** yesterday's run has RPE 8, feel 2 and the comment "Heavy legs"
- **THEN** the list for yesterday holds the run with those values

#### Scenario: Hidden activity
- **WHEN** an activity is hidden
- **THEN** it is not listed, and asking for it gives a tool error

#### Scenario: Compare with the plan
- **WHEN** an activity fulfils a structured workout
- **THEN** its detail holds the planned steps next to what was done

### Requirement: Read zones
A read tool SHALL return the heart-rate, power and pace zones and the thresholds of a sport, with units named.

#### Scenario: Ride zones
- **WHEN** a client asks for the zones of `ride` with a known FTP
- **THEN** it gets the FTP in watts and the power zones in watts

### Requirement: Change workouts as one batch
A write tool SHALL take 1 to 50 changes, each adding, updating or deleting a planned workout, and apply all of them or none. An update SHALL change only the given fields. The rules of the plan API SHALL apply. The answer SHALL hold every touched week as it is after the changes.

#### Scenario: Plan a week
- **WHEN** a client saves five new workouts for next week
- **THEN** the Planner shows all five and the answer holds that week with its planned time, load and projected form

#### Scenario: Rearrange a week
- **WHEN** a client deletes Tuesday's workout, moves Thursday's run to Wednesday and adds disc golf on Thursday
- **THEN** all three changes are visible and the moved run keeps its name, note and steps

#### Scenario: One invalid change
- **WHEN** the second of three changes has an unknown sport
- **THEN** nothing is saved and the tool error names the second change and the reason

#### Scenario: Change in the past
- **WHEN** a change adds or moves a workout to yesterday
- **THEN** nothing is saved and the tool error says the date is in the past

### Requirement: Preview of workout changes
Without an explicit request to save, the workout change tool SHALL only preview: validate the batch and return the touched weeks as they would become, saving nothing. The answer SHALL state whether the changes were saved.

#### Scenario: Preview by default
- **WHEN** a client sends two new workouts without asking to save
- **THEN** the answer shows the week with both, its load and projected form, says nothing was saved, and the Planner is unchanged

#### Scenario: Preview then save
- **WHEN** the same batch is previewed and then saved with no change in between
- **THEN** the saved week has the same planned time, load and projected form as the preview

#### Scenario: Workout without load
- **WHEN** a previewed workout has no estimated load
- **THEN** the answer names it as missing from the projected form

### Requirement: Plan the season's weeks
A write tool SHALL set the focus (Base, Build, Peak, Taper, Race, Recovery or Transition) and target time of 1 to 53 weeks, all or none. A field not given SHALL stay as it is; an empty one SHALL be cleared.

#### Scenario: Phases before a race
- **WHEN** a client sets 12 weeks to Base, Build, Recovery, Peak, Taper and Race
- **THEN** each of those weeks shows its focus in the Planner

#### Scenario: Target time kept
- **WHEN** a week with a target of 8 h gets only the focus "Taper"
- **THEN** it has the focus "Taper" and still 8 h

#### Scenario: Unknown focus
- **WHEN** one of the weeks has the focus "Hard"
- **THEN** no week is changed and the tool error lists the allowed values

### Requirement: Save an event
A write tool SHALL create a season event or update one by ID, by the rules of season events. An update SHALL change only the given fields.

#### Scenario: Race mentioned in the chat
- **WHEN** a client saves the race "Mazury Cup" on 2027-06-25 to 2027-06-27 with priority A
- **THEN** the Planner shows it as an event

### Requirement: Save feedback
A write tool SHALL save RPE, feel or a comment for an activity, changing only the given fields.

#### Scenario: Comment added
- **WHEN** an activity has the user's RPE 7 and a client saves only the comment "Exhausted the day after"
- **THEN** the activity has RPE 7 and that comment

### Requirement: Save goals and notes
Write tools SHALL create a goal or update one by ID, status included, changing only the given fields, and SHALL replace the athlete notes with a new text.

#### Scenario: Goal from the chat
- **WHEN** a client saves an FTP goal of 280 W by 2027-06-01
- **THEN** the Dashboard shows it with its progress

#### Scenario: Note from the chat
- **WHEN** a client saves notes with the new line "No training on Fridays"
- **THEN** Settings and the next training context show the new text

#### Scenario: Race goal from the chat
- **WHEN** a client saves a `race` goal linked to an event, with or without a target finish time in seconds
- **THEN** it is stored and listed among the active goals

### Requirement: Push on request
A push tool SHALL push one week to intervals.icu by the rules of plan push and report the push state and any failed workouts. No other tool SHALL send anything to intervals.icu.

#### Scenario: Push after saving
- **WHEN** a client pushes a week with three new workouts
- **THEN** three workouts are sent and the answer says the week is pushed

#### Scenario: Saving does not push
- **WHEN** a client saves workout changes
- **THEN** no request is sent to intervals.icu and the answer says the week is not pushed

#### Scenario: Push without credentials
- **WHEN** a client pushes a week without credentials configured
- **THEN** it gets a tool error saying sync is not configured

### Requirement: Readable tool errors
A refused tool call SHALL return a tool error with a reason the model can act on. An unexpected failure SHALL be logged and reported without internal details. Neither SHALL reveal the intervals.icu key.

#### Scenario: Unknown workout
- **WHEN** a change updates workout 999, which does not exist
- **THEN** the tool error says that workout was not found

### Requirement: Daily state in the training context
The training context SHALL also hold the readiness score with its level, parts and provisional mark, the check-ins of the last 7 days, and the newest VO2 max. Its guidance SHALL tell the client to respect an illness event, or a check-in note that reports illness or injury, when planning.

#### Scenario: Ill athlete
- **WHEN** an illness event covers today and today's check-in has the note "Fever"
- **THEN** the context holds the event, the note and a readiness of at most 24

#### Scenario: No check-ins
- **WHEN** nothing was checked in
- **THEN** the list is empty and the answer is valid

### Requirement: Read health history
A read tool SHALL return, for a range of at most 366 days, one entry per day that has health data or a check-in, oldest first, with HRV, resting heart rate, sleep time and score, the four check-in answers, the alcohol of the day before and the note, each none when missing. Its description SHALL say which end of each check-in scale is good and what the alcohol values mean.

#### Scenario: Relate sleep and stress
- **WHEN** a client asks for the last 90 days
- **THEN** each entry holds the sleep and the check-in of the same day

#### Scenario: Only a check-in
- **WHEN** a day has a check-in but no health data
- **THEN** its entry holds the answers, and the health values are none

#### Scenario: Range too long
- **WHEN** a client asks for 400 days
- **THEN** it gets a tool error naming the limit

### Requirement: Server name
The MCP server SHALL introduce itself to clients as `runtime`, in its name and in its guidance.

#### Scenario: Client connects
- **WHEN** a client initializes a connection
- **THEN** the server name is `runtime` and the guidance calls the product runtime
