# mcp-server Specification Delta

## RENAMED Requirements

- FROM: `### Requirement: Local requests only`
- TO: `### Requirement: Accepted hosts and origins`

## MODIFIED Requirements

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
