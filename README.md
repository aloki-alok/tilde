# Tilde

An open source status page you host yourself. It draws your status in text characters, and the whole page changes with it.

![A green status page. Large letters made of text characters say All good, over a moving wave.](docs/assets/status-operational.png)

| Degraded | Outage |
| --- | --- |
| ![Amber page: Running slow](docs/assets/status-degraded.png) | ![Red page: Service outage](docs/assets/status-outage.png) |
| **Maintenance** | **Data is late** |
| ![Blue page: Planned work](docs/assets/status-maintenance.png) | ![Grey page: Status delayed](docs/assets/status-delayed.png) |

You can tell what is going on from across the room. A healthy page has a big slow wave, an outage is a flat line with static, and maintenance moves in square steps. If the checks stop arriving, the page turns grey and says so. It never claims to be healthy on old data. Until the first live check loads, it says it is still checking.

[See it move](https://aloki-alok.github.io/tilde/), or [look at every situation, the emails and the phone view](docs/visual-review.md)

## Start it

```sh
mkdir -p my-status && docker run -d --name status --restart unless-stopped -p 8080:8080 -v ./my-status:/status ghcr.io/aloki-alok/tilde
```

Open `http://localhost:8080`. That is the whole install: it checks your services, keeps their history and serves the page, on Intel and ARM servers.

It writes a starter site to `my-status`. Change the names, addresses, logo and colors there, then run `docker restart status`. You never touch the code.

## What visitors get

- **90 days per service,** one character a day, with uptime to three decimals. Hover, tap or use the arrow keys for the details of a day.
- **Incidents that open in place,** with a connected timeline and a link they can share.
- **Email updates** that look like the page. They confirm the address first, and every update has an unsubscribe link.
- **Times in your zone and theirs.** The page uses UTC unless you change it.
- **Live updates** without a reload.
- **Keyboard, screen reader and reduced motion support.**

## Make it yours

Everything is in `my-status/status.config.json`: name, logo, services, links, words and five colors.

```json
{ "componentId": "api", "name": "API", "group": "Platform", "icon": "{ }" }
```

An icon is up to three characters. Set your five colors, and the page and the emails work out every other shade and keep the text readable. The [configuration guide](docs/self-hosting/configuration.md) lists every setting.

When something breaks, post it from the server. The page shows it within a minute:

```sh
docker exec -it status status incident open
```

Next: [your own address, updates and backups](docs/self-hosting/README.md), [email updates](docs/self-hosting/ses.md), or [your history from Uptime Kuma](docs/self-hosting/kuma-history-migration.md).

## Use it with a coding agent

The repo has skills for Claude Code, Codex and other agents that read `SKILL.md` files:

| Skill | Ask for it like this |
| --- | --- |
| [`status-site-setup`](skills/status-site-setup/SKILL.md) | "Set up a status page for our API and website" |
| [`status-incident-write`](skills/status-incident-write/SKILL.md) | "Checkout is failing, write the status update" |

Add them to your own project. This copies the two skill files, not the whole repo:

```sh
npx skills add aloki-alok/tilde
```

The agent drafts an incident, and a person publishes it.

Each status site also serves `/llms.txt` and `/current.json`, so any agent can answer "is their API working?" with one request and no key.

## Work on it

You need [Bun](https://bun.sh) 1.3.14.

```sh
git clone https://github.com/aloki-alok/tilde
cd tilde
bun install --frozen-lockfile
bun run dev
```

Open `http://localhost:4321/v/outage/`, then swap `outage` for `operational`, `planned`, `maintenance`, `degraded` or `delayed`.

```sh
bun run check
bun run check:all
```

`check` runs lint, types, unit tests and the build. `check:all` adds the browser tests. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, or [AGENTS.md](AGENTS.md) if you are an agent.

## License

[AGPL-3.0](LICENSE). The font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the SIL Open Font License.
