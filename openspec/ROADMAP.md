# Planned changes

Ideas agreed on but not yet proposed. Turn one into a change with the openspec-propose skill and remove it from this list. Listed in order.

## 1. remote-access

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

## 2. garmin-export-history

Garmin's data export holds history that intervals.icu may not take over. The user's file covers daily summaries (resting heart rate) and sleep since 2019, VO2 max since 2022, and health status (check whether it holds HRV) since 2025. The app reads VO2 max and the HRV range from Garmin for the last 365 days only.

- First compare with what intervals.icu shows after its own Garmin import; import only what is missing.
- Never overwrite a value that intervals.icu or Garmin's API already gives.
