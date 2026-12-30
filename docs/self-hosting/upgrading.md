# Upgrade from an older version

Tilde was called `uptime-status` until December 2026. Old GitHub links still work. Your config, data folder and `STATUS_` variables keep their names.

## Move to the one-container start

The container now serves the page too. The separate build and the copy of `current.json` every minute are no longer needed.

1. Stop the old monitor.
2. Copy its `monitor.db`, `monitor.db-wal` and `monitor.db-shm` files into `my-status/data/`, in the folder that holds your `status.config.json`.
3. Give the folder to your own user with `sudo chown -R "$(id -u):$(id -g)" my-status`. The old container used another user, and the new one writes as the folder's owner.
4. Start the container as in [Run your status page](README.md).

To keep the page on a static host, build the image with `docker build --target monitor .`. It works as the old image did.

These parts are gone, because nothing finished used them: the AWS preview, the Cloudflare email Worker, and the `smtp` and `resend` email settings. Amazon SES is the one way to send email.

The Uptime Kuma import is one command now, `status history import`. A config with an `uptime-kuma` source no longer validates, so remove that source. Days you imported before stay on the page, and `status history undo` removes them.

`bun run status snapshot probe` and the `/runtime/site-config.json` page are gone too.

## Move to the text look

The page and the emails have one new look. Two settings are gone, so an old `status.config.json` fails validation until you remove them.

1. Delete `presentation.bannerVariant`. There is one layout now.
2. Delete `presentation.groupIcons`. To show an icon, add `icon` to a component: one to three ASCII characters, such as `{ }`.
3. Check `brand.logoDarkPath`. The page is always dark, so this logo must be light-colored.
4. If you set `subscriptions.templates.logoPath`, point it at a light-colored PNG. Email backgrounds are dark too.
5. Run `bun run status validate /absolute/path/status.config.json`.

### What moved

| Old address | Now |
| --- | --- |
| `/history/` | `/#past-incidents` |
| `/maintenance/` | `/`, above the services |
| `/incidents/<slug>/` and `/incidents/?id=<slug>` | `/#incident-<slug>` |
| `/v/1/`, `/v/2/`, `/v/3/`, `/v/stale/` | `/v/operational/`, `/v/planned/`, `/v/maintenance/`, `/v/degraded/`, `/v/outage/`, `/v/delayed/` (example mode only) |

The first three redirect, so old links in emails and chats still work.

### What changed for visitors

- "Degraded" is a public state with its own color. It used to show as an outage.
- The light theme and its switch are gone.
- A past incident opens on the same page.
- Uptime shows three decimals. It reads 100% only when no measured day lost time.
