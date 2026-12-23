## ADDED Requirements

### Requirement: Filter results replace the list
When a filter changes (name, date range or sport), the Activities screen SHALL keep showing the current list until the first page of new results arrives and then replace it in one step, without placeholders or an empty list in between. The first load of the screen still shows placeholders.

#### Scenario: Typing a search
- **WHEN** the list shows 20 activities and the user types "tempo"
- **THEN** the 20 tiles stay shown until the results arrive, then only the matching tiles are shown, with no placeholder tiles in between

#### Scenario: Filter with no results
- **WHEN** the new filter matches no activity
- **THEN** the current list stays until the response arrives and is then replaced by the empty message
