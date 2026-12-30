# Upgrade a site to the text look

The page and the emails have one new look. Two settings are gone, so an old `status.config.json` fails validation until you remove them.

1. Delete `presentation.bannerVariant`. There is one layout now.
2. Delete `presentation.groupIcons`. To show an icon, add `icon` to a component: one to three ASCII characters, such as `{ }`.
3. Check `brand.logoDarkPath`. The page is always dark, so this logo must be light-colored.
4. If you set `subscriptions.templates.logoPath`, point it at a light-colored PNG. Email backgrounds are dark too.
5. Run `bun run status validate /absolute/path/status.config.json`.

## What moved

| Old address | Now |
| --- | --- |
| `/history/` | `/#past-incidents` |
| `/maintenance/` | `/`, above the services |
| `/incidents/<slug>/` and `/incidents/?id=<slug>` | `/#incident-<slug>` |
| `/v/1/`, `/v/2/`, `/v/3/`, `/v/stale/` | `/v/operational/`, `/v/planned/`, `/v/maintenance/`, `/v/degraded/`, `/v/outage/`, `/v/delayed/` (example mode only) |

The first three redirect, so old links in emails and chats still work.

## What changed for visitors

- "Degraded" is a public state with its own color. It used to show as an outage.
- The light theme and its switch are gone.
- A past incident opens on the same page.
- Uptime shows three decimals. It reads 100% only when no measured day lost time.
