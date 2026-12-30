---
name: status-site-setup
description: Set up or change a public status page built with uptime-status. Use when someone wants a status page for their product, wants to add, rename, group or remove a service on it, or wants to change its logo, colors, words, icons, links, time zone or how often it checks.
---

# Set up a status site

A site is one folder: `status.config.json` plus its logo files. It lives in its own repo or folder. Platform code stays unchanged.

1. **List the services.** Read the product's docs, site and health endpoints. Name each service the way a customer says it. Group them by what a customer uses. Done when each service has a public name, a group and one HTTPS address that answers without a login.
2. **Show the person the list and wait for a yes.** Ask for the status page's hostname and the logo file in the same message. Names and groups are public. Supplier names, internal hosts and team names stay out of them.
3. **Create the site.** Run `mkdir -p my-status && docker run -d --name status --restart unless-stopped -p 8080:8080 -v ./my-status:/status ghcr.io/aloki-alok/uptime-status`. It writes a starter site to `my-status` and serves it at `http://localhost:8080`. Done when that page loads.
4. **Fill in the config.** The [configuration guide](https://github.com/aloki-alok/uptime-status/blob/main/docs/self-hosting/configuration.md) explains each field, and there is a [full example](https://github.com/aloki-alok/uptime-status/blob/main/examples/status.config.json). Replace every starter value: the names, `siteId`, `domains.primary`, `brand.homeUrl`, and the files in `assets/`. Keep `subscriptions.enabled` false until email delivery is set up.
   - Services: one `https` source per address, and one component that points at it. Use the same id for `sourceId`, `componentId` and `monitorRef`.

     ```json
     { "sourceId": "api", "adapter": "https", "url": "https://api.example.com/health" }
     ```

   - Logo: a light-colored file at `brand.logoDarkPath`, because the page is dark.
   - Icon: one to three ASCII characters per service.
   - Colors: five distinct hex values in `semanticColors`. The page derives the rest.
   - Time zone: `UTC`, unless every customer is in one zone.
5. **Restart and check.** Run `docker restart status`, then `docker logs --tail 20 status`. It names each wrong field. Also search the folder for "My service", "change-me" and "example.com". Done when the log says the page is ready and the search finds nothing.
6. **Look at it.** Open the page at desktop and phone width. Done when the logo and every name are readable and each service shows its real state.
7. **Go live.** Follow the [self-hosting guide](https://github.com/aloki-alok/uptime-status/blob/main/docs/self-hosting/README.md) on a server that is not the product's own. DNS changes, paid resources and turning on email each need the person's yes.

## Gotchas

- `staleAfterSeconds` must be at least twice `pollIntervalSeconds`.
- The monitor follows redirects, so an address that sends visitors to a working login page counts as operational.
- Monitor addresses stay on the server. The page and `current.json` never show them.
- Changing a `componentId` starts its history again. To rename a service, change `name`.
