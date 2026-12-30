export const REPOSITORY = "https://github.com/aloki-alok/tilde";
export const GUIDE = `${REPOSITORY}/blob/main/docs/self-hosting/README.md`;
export const TITLE = "Tilde: an open source status page you host yourself";
export const DESCRIPTION =
  "A free, self-hosted status page drawn in text characters. It checks your services, shows 90 days of uptime, and emails your updates to people who sign up.";

export const questions = [
  {
    question: "Is it free?",
    answer:
      "Yes. The code is open source under the AGPL-3.0 license, for personal and company use. You pay only for the server you run it on. If you change the code and offer it to other people as a service, share your changes under the same license.",
  },
  {
    question: "What do I need to run it?",
    answer:
      "A small Linux server with Docker, Intel or ARM. One container does the checks and serves the page. Put it on a different provider from your product, so the page stays up when your own servers don't.",
  },
  {
    question: "Can I move from Uptime Kuma?",
    answer:
      "Yes, from Uptime Kuma 2.2.0 on SQLite. Import a backup before the first start, and your daily history comes with you, so the page doesn't start empty.",
  },
  {
    question: "Can visitors get updates by email?",
    answer:
      "Yes, through Amazon SES. They confirm their address first, and every update has an unsubscribe link. You choose for each update whether it goes out by email.",
  },
  {
    question: "What happens when the checks stop?",
    answer:
      "The page turns grey and says the data is late. It does not keep showing green on old checks.",
  },
  {
    question: "Can I use my own colors and logo?",
    answer:
      "Yes. Name, logo, services, words and five colors sit in one JSON file. The page and the emails work out every other shade and keep the text readable.",
  },
];

export const SETUP_PROMPT = `Set up a public status page for my product with Tilde, from start to finish.

1. Read ${REPOSITORY.replace("github.com", "raw.githubusercontent.com")}/main/skills/status-site-setup/SKILL.md and follow its steps.
2. Find my product's name, services, public addresses and logo in this project. Ask me only for what you can't find.
3. Run it with Docker, check the page yourself, then show it to me.
4. Help me put it online at my own address. Ask me before anything that costs money, changes DNS or sends email.`;

export const prompts = [
  "Add our new search service to the status page",
  "Checkout is failing. Write the status update",
];

export const PUBLISHING = `$ status incident open --notify
...
PUBLIC NOTICE PREVIEW
Requests are failing
Services: Public API
Impact: major outage
Email subscribers: Yes

Type PUBLISH to make this public,
or press Enter to cancel: PUBLISH`;

export const QUICK_START = [
  "mkdir -p my-status",
  "docker run -d --name status -p 8080:8080 \\",
  "  --restart unless-stopped \\",
  "  -v ./my-status:/status \\",
  "  ghcr.io/aloki-alok/tilde",
].join("\n");
