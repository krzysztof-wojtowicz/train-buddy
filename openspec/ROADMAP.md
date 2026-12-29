# Planned changes

Ideas agreed on but not yet proposed. Turn one into a change with the openspec-propose skill and remove it from this list. In order; all of them come after `rebrand-runtime`.

## 1. repo-hygiene

The repository stays public, with its history, fixtures and commit e-mail as they are (decided 2026-12-29).

- Scan the whole history with `gitleaks`. A pattern search on 2026-12-29 found no keys.
- `.claude/settings.json` denies reading `./.env` and `./data/**` only, while the keys are in `backend/.env`: cover `backend/.env` and `backend/data/` too.

## 2. raspberry-pi-deployment

Target: Raspberry Pi 5, Raspberry Pi OS Lite, Docker, next to other containers.

- `compose.yaml`, the service-operations spec and `test_deployment.py` require `linux/amd64`: build for arm64.
- Scheduled backup with `scripts/backup.sh` and a copy off the Pi. Open: where to, and how many copies to keep.
- README, `CLAUDE.md` and the spec describe an Ubuntu server.
- Move the existing data to the Pi, if any is to be kept.

## 3. remote-access

Address: `runtime.krzysztofwojtowicz.com`, through Cloudflare Tunnel with Cloudflare Access in front, so the app gets no accounts or passwords of its own. Accepted: Cloudflare decrypts the traffic. The API has no protection today, so Access must work before the hostname is published.

- **User, any time before**: move the DNS of the domain from Hostido to Cloudflare. The site stays on Vercel ("DNS only" records), the registration at Hostido. Compare all records, mail included, and turn DNSSEC off before changing the nameservers.
- **Tunnel**: `cloudflared` in Compose; the app publishes no port on the LAN. Let the tunnel validate the Access token, if it can.
- **UI**: Access lets in one e-mail address, session of one month.
- **MCP**: `/mcp` accepts only localhost: allow the public host. Claude calls from Anthropic's cloud, with a service token in the `Authorization` header. Not tested yet; fallback: Access Managed OAuth. Do not rely on Anthropic's IP ranges.
- **Calendar**: calendar apps cannot log in, so the feed moves to a long random address that Settings can replace. Only that path skips Access. Keep the address out of the logs.
- **Expired session**: API calls redirected to the login would look like "offline". Detect it and send the user to log in.
- **PWA**: the manifest is requested without cookies, so Access would block it (`crossorigin="use-credentials"`). Check login, icon and notifications in the installed app on an iPhone.
- **Copy**: Settings and README still speak of the tailnet.
- **User, after**: install the app at the new address, turn notifications on, subscribe to the calendar and add the connector again.
