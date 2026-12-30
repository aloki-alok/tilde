# uptime-status

An open source status page you host yourself. It draws your status in text characters, and the whole page changes with it.

![A green status page. Large letters made of text characters say All good, over a moving wave.](docs/assets/status-operational.png)

| Degraded | Outage |
| --- | --- |
| ![Amber page: Running slow](docs/assets/status-degraded.png) | ![Red page: Service outage](docs/assets/status-outage.png) |
| **Maintenance** | **Data is late** |
| ![Blue page: Planned work](docs/assets/status-maintenance.png) | ![Grey page: Status delayed](docs/assets/status-delayed.png) |

You can tell what is going on from across the room. A healthy page has a big slow wave, an outage is a flat line with static, and maintenance moves in square steps. If the checks stop arriving, the page turns grey and says so. It never claims to be healthy on old data. Until the first live check loads, it says it is still checking.

[See every situation, the emails and the phone view](docs/visual-review.md)

## Try it

You need [Bun](https://bun.sh) 1.3.14.

```sh
git clone https://github.com/aloki-alok/uptime-status
cd uptime-status
bun install --frozen-lockfile
bun run dev
```

Open `http://localhost:4321/v/outage/`, then swap `outage` for `operational`, `planned`, `maintenance`, `degraded` or `delayed`.

## What visitors get

- **90 days per service,** one character a day, with uptime to three decimals. Hover, tap or use the arrow keys for the details of a day.
- **Incidents that open in place,** with a connected timeline and a link they can share.
- **Email updates** that look like the page. They confirm the address first, and every update has an unsubscribe link.
- **Times in your zone and theirs.** The page uses UTC unless you change it.
- **Live updates** without a reload.
- **Keyboard, screen reader and reduced motion support.**

## Make it yours

Everything lives in one JSON file: name, logo, services, links, words and five colors. You don't edit the code.

```sh
bun run status init ./my-status
bun run status validate ./my-status/status.config.json
```

Give a service an icon with up to three characters:

```json
{ "componentId": "api", "name": "API", "group": "Platform", "icon": "{ }" }
```

Set your five colors, and the page and the emails work out every other shade and keep the text readable. The [configuration guide](docs/self-hosting/configuration.md) lists every setting.

## Put it live

| Part | What it does | Runs on |
| --- | --- | --- |
| Page | Static files | Any static host |
| Monitor | Checks your services and publishes `current.json` | A small server, with Docker |
| Email updates | Sign-ups and delivery | The monitor's server with Amazon SES. A Cloudflare Worker with Resend can take sign-ups, but does not send incident emails yet |

Start with the [self-hosting guide](docs/self-hosting/README.md). It says what is ready and what is still planned. Moving from Uptime Kuma? You can [bring your history](docs/self-hosting/kuma-history-migration.md).

Already running an older version? Read [what to change](docs/self-hosting/upgrading.md).

## Use it with a coding agent

The repo has skills for Claude Code, Codex and other agents that read `SKILL.md` files:

| Skill | Ask for it like this |
| --- | --- |
| [`status-site-setup`](skills/status-site-setup/SKILL.md) | "Set up a status page for our API and website" |
| [`status-incident-write`](skills/status-incident-write/SKILL.md) | "Checkout is failing, write the status update" |

Add them to your own project. This copies the two skill files, not the whole repo:

```sh
npx skills add aloki-alok/uptime-status
```

The agent drafts an incident, and a person publishes it.

Each status site also serves `/llms.txt` and `/current.json`, so any agent can answer "is their API working?" with one request and no key.

## Work on it

```sh
bun run check
bun run check:all
```

`check` runs lint, types, unit tests and the build. `check:all` adds the browser tests. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, or [AGENTS.md](AGENTS.md) if you are an agent.

## License

[AGPL-3.0](LICENSE). The font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the SIL Open Font License.
