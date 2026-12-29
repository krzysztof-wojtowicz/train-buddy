# Spec Delta

## ADDED Requirements

### Requirement: Server name
The MCP server SHALL introduce itself to clients as `runtime`, in its name and in its guidance.

#### Scenario: Client connects
- **WHEN** a client initializes a connection
- **THEN** the server name is `runtime` and the guidance calls the product runtime
