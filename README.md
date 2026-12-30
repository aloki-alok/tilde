# Tilde

An open source status page you can read from across the room. It checks your services every minute, and the whole page changes when one of them breaks.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/status-operational.png">
  <img src="docs/assets/status-changes.webp" width="100%" alt="The status page goes from green, All good, to amber, Running slow, to red, Service outage, to blue, Planned work, and back to green.">
</picture>

[Try it live](https://aloki-alok.github.io/tilde/), or [see every situation, the emails and the phone view](docs/visual-review.md).

## Start it

**With a coding agent.** Paste this into Claude Code, Codex, Cursor or any other:

```text
Set up a public status page for my product with Tilde, from start to finish.

1. Read https://raw.githubusercontent.com/aloki-alok/tilde/main/skills/status-site-setup/SKILL.md and follow its steps.
2. Find my product's name, services, public addresses and logo in this project. Ask me only for what you can't find.
3. Run it with Docker, check the page yourself, then show it to me.
4. Help me put it online at my own address. Ask me before anything that costs money, changes DNS or sends email.
```

**By hand.** You need [Docker](https://docs.docker.com/get-started/get-docker/) and one command:

```sh
mkdir -p my-status && docker run -d --name status --restart unless-stopped -p 8080:8080 -v ./my-status:/status ghcr.io/aloki-alok/tilde
```

Open `http://localhost:8080`. Your names, addresses, logo and colors are in `my-status`. Change them, then run `docker restart status`.

## What visitors get

<p>
  <img src="docs/assets/past-incident.png" width="63%" alt="A past incident open on the page, with its start, end and every update on a connected line">
  <img src="docs/assets/email-outage.png" width="33%" alt="The outage email: red, with the same large letters as the page">
</p>

- 90 days of history for each service, one character a day
- Incidents that open on the same page, each with its own link
- Email updates, with a confirmation first and an unsubscribe link in each one
- Times in UTC and in their own zone
- Live updates without a reload

## Make it yours

Everything is in `my-status/status.config.json`:

```json
{ "componentId": "api", "name": "API", "group": "Platform", "icon": "{ }" }
```

The [configuration guide](docs/self-hosting/configuration.md) lists every setting.

When something breaks, post it from the server:

```sh
docker exec -it status status incident open
```

Next: [your own address, updates and backups](docs/self-hosting/README.md), [email updates](docs/self-hosting/ses.md), or [your history from Uptime Kuma](docs/self-hosting/kuma-history-migration.md).

## Use it with a coding agent

Two skills help after the setup:

| Skill | Ask for it like this |
| --- | --- |
| [`status-site-setup`](skills/status-site-setup/SKILL.md) | "Add our new search service to the status page" |
| [`status-incident-write`](skills/status-incident-write/SKILL.md) | "Checkout is failing, write the status update" |

Add them to your project:

```sh
npx skills add aloki-alok/tilde
```

Any agent can read your status at `/current.json`, with no key.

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

`check:all` adds the browser tests. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, or [AGENTS.md](AGENTS.md) if you are an agent.

## License

[AGPL-3.0](LICENSE). The font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the SIL Open Font License.
