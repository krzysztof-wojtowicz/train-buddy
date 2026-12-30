# remote-access Specification

## Purpose

How the service is reached from outside the home network, and how the athlete's data stays closed to everyone else.

## ADDED Requirements

### Requirement: Login before the service
In production the service SHALL answer a request addressed to its public host only when it carries a valid, unexpired Cloudflare Access token issued by the configured team for a configured application. Requests addressed to localhost SHALL need no token. The calendar feed address is the only exception.

#### Scenario: Signed-in user
- **WHEN** a request to the public host carries a valid Access token
- **THEN** it is answered like a local one

#### Scenario: No token
- **WHEN** a request for the frontend, the API or `/mcp` under the public host carries no Access token
- **THEN** it is refused with 403 and no data is returned

#### Scenario: Wrong token
- **WHEN** the token is expired, signed with another key, from another team or meant for another application
- **THEN** the request is refused with 403

#### Scenario: Local request
- **WHEN** a request addressed to localhost carries no token
- **THEN** it is answered

#### Scenario: Signing keys unavailable
- **WHEN** the keys to check a token cannot be loaded
- **THEN** the request is refused with 503

### Requirement: Closed without configuration
In production, a request addressed to any host other than localhost and the configured public host SHALL be refused. Without a configured public host this SHALL cover every host but localhost.

#### Scenario: Hostname published too early
- **WHEN** remote access is not configured and a request arrives under a public host name
- **THEN** it is refused with 403

#### Scenario: Unknown host
- **WHEN** remote access is configured and a request carries another host name
- **THEN** it is refused with 403, with or without a token

### Requirement: Tunnel without open ports
The project SHALL provide an optional Compose service that connects the app to Cloudflare Tunnel. The app SHALL stay published on the host's loopback address only.

#### Scenario: Tunnel not configured
- **WHEN** the stack starts without the tunnel being enabled
- **THEN** the app runs and no tunnel container starts

#### Scenario: Restart with the tunnel
- **WHEN** the tunnel is enabled and the host reboots
- **THEN** the app is reachable at its public address again without manual steps
