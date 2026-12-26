# Spec Delta

## MODIFIED Requirements

### Requirement: Single-process serving
One process SHALL serve the JSON API under `/api`, the MCP server at `/mcp` and the built frontend; any other path not matching a static file SHALL return the frontend entry page.

#### Scenario: Deep link to a frontend route
- **WHEN** a browser requests a non-API path such as `/activities`
- **THEN** the frontend entry page is returned

#### Scenario: Unknown API route
- **WHEN** a client requests an undefined path under `/api`
- **THEN** the service answers 404 with a JSON error, not the frontend page

#### Scenario: MCP path is not a frontend route
- **WHEN** a browser opens `/mcp`
- **THEN** the MCP server answers, not the frontend entry page
