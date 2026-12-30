# settings Specification Delta

## MODIFIED Requirements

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
