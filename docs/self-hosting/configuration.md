# Configuration

Site configuration is JSON validated against schema version `1.0.0`. Use `examples/status.config.json` as the smallest complete example and `examples/second-site.config.json` to verify site isolation.

Run field-level validation before building:

```sh
bun run status validate /absolute/path/status.config.json
```

The same canonical validator also runs when the web application loads build data, including during `bun run dev`, `bun run build`, and `bun run test:sites`.

## Build inputs

| Variable               | Required                                                | Purpose                                                                        |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `STATUS_SITE_CONFIG` | No for the bundled example, yes for another site      | Absolute path, or path relative to `apps/web`, to a site JSON file           |
| `STATUS_SNAPSHOT_PATH` | Required for `production` mode                          | Absolute path, or path relative to `apps/web`, to a normalized status snapshot |
| `PORT`                 | Only for `bun run dev:api` when port 3000 is unsuitable | Port for the Elysia probe service                                              |

`examples/.env.example` is a variable reference. The repository does not currently provide a command that copies or validates an environment file.

`doctor` checks environment variables named by `environment` secret references in site configuration. An `uptime-kuma` source, SMTP and Resend each name their own variable. It checks presence only and does not connect to a provider. AWS Secrets Manager references are not resolved by the current command.

## Site fields

### Identity and domains

- `schemaVersion` must be `1.0.0`.
- `deploymentMode` is `example` or `production`. Production mode rejects fixture monitoring.
- `siteId` is a lowercase slug containing letters, digits, and hyphens.
- `displayName` and `legalName` are public identity fields.
- `locale` must be accepted by `Intl.Locale`.
- `timeZone` must be an IANA timezone accepted by `Intl.DateTimeFormat`. `UTC` is the usual choice. Visitors in another zone also see their own time.
- `domains.primary` is required. `legacy` and `preview` are optional. Values are hostnames without schemes or paths and must be unique.

### Brand and community

- `brand.homeUrl` must be an HTTPS URL without credentials, query text, or a fragment.
- `brand.homeLinkLabel` optionally names the header button linking to `brand.homeUrl`. It defaults to the hostname. Phones hide this link.
- `brand.logoDarkPath` is the logo on the page. The page is always dark, so use a light-colored logo. `brand.faviconPath` is also required.
- `brand.logoLightPath`, `brand.iconLightPath` and `brand.iconDarkPath` are optional. The page does not use them. They stay available under `/site-assets/`.
- Logo, icon, favicon, and optional email media paths begin with `./`, stay inside the site directory, and contain no empty, `.` or `..` path segments.
- `brand.logoAlt` describes the site identity, not the image appearance.
- `community` is optional. Its `kind` is `discord`, `forum`, or `community`, and its URL must use HTTPS.
- `footer.sections` is optional. Without it, the footer links to `brand.homeUrl` and to the community page. Each section has a heading and up to eight labeled HTTPS links. Deployments choose their own resources, community, and legal links; no HTML or script content is accepted.

### Presentation

- `statusCopy` supplies the headline for each state. When a problem affects one service, the page names it instead ("There is an outage on Public API").
- Each semantic color is a six-digit hex value. Operational, maintenance, degraded, outage, and unknown colors must be distinct and must support readable light or dark text. The page and the emails derive every shade from these five colors and keep the text readable.

### Monitoring and components

- `pollIntervalSeconds` is an integer from 30 through 300.
- `staleAfterSeconds` is an integer from 60 through 900 and must be at least twice the poll interval.
- Each monitoring `sourceId` is unique.
- `fixture` sources are allowed only in example mode.
- An `https` source checks one public address. It needs `url`. `timeoutMs`, `intervalSeconds`, `acceptedStatus` and `confirmRetries` are optional. The defaults accept any 200 to 299 answer within 10 seconds and check again once before a failure counts. Redirects are followed.
- An `uptime-kuma` source contains a managed secret reference. The AWS publisher resolves one Secrets Manager secret, validates the private export, and retains the last valid public snapshot when Kuma is unavailable.
- Each component has a unique `componentId`, a public name and group, a valid `sourceId`, a `monitorRef`, and a `showLatency` choice.
- `icon` is optional: one to three ASCII characters beside the name, such as `{ }`, `>_` or `</>`.
- `monitorRef` names the monitor inside the source: the monitor ID for Uptime Kuma, or the `componentId` for `https`.
- `retention.dailyDays` is optional: how many days of history the monitor keeps. The default is 360, and the lowest value is 90.
- A source and monitor reference pair may map to only one public component.

Keep secrets out of this file: no address with a key in it, API token, SMTP password, AWS key, or subscriber address in this JSON file. Store only a secret provider and reference.

### Subscriptions

`disabledReason` is a short note for whoever reads the file. Visitors never see it.

Keep delivery disabled until the selected provider and persistence path pass a canary:

```json
{
  "subscriptions": {
    "enabled": false,
    "disabledReason": "delivery-not-configured",
    "doubleOptIn": true
  }
}
```

`templates.logoPath` puts a logo in the emails. Email backgrounds are dark, so use a light-colored PNG. Without it, the emails show `displayName` as text.

The schema accepts SES, SMTP, and Resend settings. Amazon SES works with the server in this repo, and Resend works with the Cloudflare Worker for sign-up confirmations only. The Worker does not send incident or maintenance emails yet. SMTP has no sender yet. Read [Amazon SES](ses.md) or [Cloudflare and Resend](cloudflare-resend.md) before changing `enabled` to `true`.

## Snapshot input

Production builds require `STATUS_SNAPSHOT_PATH`. The snapshot must pass the shared status schema, contain exactly the component IDs declared by the site, and contain a complete 90-day history for every component. Invalid, missing, extra, or mismatched components stop the build.

The build reads a file. It does not fetch Kuma or publish output. The separate AWS publisher performs that work on a one-minute schedule.

## Asset boundary

Assets resolve relative to the selected site configuration file, not the repository root. Keep site configuration and its assets together. The asset route rejects paths that escape that directory.
