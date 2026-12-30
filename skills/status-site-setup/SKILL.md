---
name: status-site-setup
description: Set up or change a public status page built with uptime-status. Use when someone wants a status page for their product, wants to add, rename, group or remove a service on it, or wants to change its logo, colors, words, icons, links, time zone or how often it checks.
---

# Set up a status site

A site is one folder: `status.config.json` plus its logo files. It lives in its own repo or folder. Platform code stays unchanged.

1. **List the services.** Read the product's docs, site and health endpoints. Name each service the way a customer says it. Group them by what a customer uses. Done when each service has a public name, a group and one HTTPS address that answers without a login.
2. **Show the person the list and wait for a yes.** Names and groups are public. Supplier names, internal hosts and team names stay out of them.
3. **Create the site.** Run `bun run status init <folder>` in the uptime-status checkout.
4. **Fill in the config.** `docs/self-hosting/configuration.md` explains each field, and `examples/status.config.json` is a full example. Keep `subscriptions.enabled` false until email delivery is set up.
   - Logo: a light-colored file at `brand.logoDarkPath`, because the page is dark.
   - Icon: one to three ASCII characters per service.
   - Colors: five distinct hex values in `semanticColors`. The page derives the rest.
   - Time zone: `UTC`, unless every customer is in one zone.
5. **Validate.** Run `bun run status validate <folder>/status.config.json`. Done when it reports no issue.
6. **Preview each situation.** Copy the config beside itself as `preview.config.json`. In the copy, set `deploymentMode` to `example` and replace `monitoring.sources` with one `fixture` source that every component uses. Run `STATUS_SITE_CONFIG=<absolute path to the copy> bun run dev` and open `/v/operational/`, `/v/maintenance/`, `/v/degraded/`, `/v/outage/` and `/v/delayed/`. Done when you have looked at each one at desktop and phone width, and the logo and names are readable.
7. **Go live.** Follow `docs/self-hosting/README.md` for the host the person chose. DNS changes, paid resources and turning on email each need the person's yes.

## Gotchas

- `STATUS_SITE_CONFIG` resolves relative to `apps/web`, so pass an absolute path.
- `staleAfterSeconds` must be at least twice `pollIntervalSeconds`.
- An address that redirects needs its code in `acceptedStatus`, such as `["200-299", "302"]`.
- Monitor addresses stay out of a production build. The Cloudflare email setup is the exception: its Worker reads the config from the build and blocks public access, so serve that build only through the Worker.
- Changing a `componentId` starts its history again. To rename a service, change `name`.
