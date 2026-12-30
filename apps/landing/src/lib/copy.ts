export const REPOSITORY = "https://github.com/aloki-alok/uptime-status";
export const GUIDE = `${REPOSITORY}/blob/main/docs/self-hosting/README.md`;
export const TITLE = "uptime-status: an open source status page you host yourself";
export const DESCRIPTION =
  "A free, self-hosted status page drawn in text characters. It checks your services, shows 90 days of uptime, and emails people when something breaks.";

export const questions = [
  {
    question: "Is it free?",
    answer:
      "Yes. The code is open source under the AGPL-3.0 license, for personal and company use. You pay only for the server you run it on. If you change the code and offer it to other people as a service, share your changes under the same license.",
  },
  {
    question: "What do I need to run it?",
    answer:
      "Any static host for the page, and a small server with Docker for the monitor. The page is plain files, so it stays up when your own servers don't. Put it on a different provider from your product.",
  },
  {
    question: "Can I move from Uptime Kuma?",
    answer:
      "Yes, from Uptime Kuma 2.2.0 on SQLite. Import a backup before you start the monitor, and your daily history comes with you, so the page doesn't start empty.",
  },
  {
    question: "Can visitors get updates by email?",
    answer:
      "Yes. They confirm their address first, and every email has an unsubscribe link. Delivery runs on Amazon SES, or on Cloudflare with Resend. You choose for each update whether it goes out by email.",
  },
  {
    question: "What happens when the monitor stops?",
    answer:
      "The page turns grey and says the data is late. It never keeps showing green on old checks.",
  },
  {
    question: "Can I use my own colors and logo?",
    answer:
      "Yes. Name, logo, services, words and five colors sit in one JSON file. The page and the emails work out every other shade and keep the text readable.",
  },
];

export const prompts = [
  "Set up a status page for our API and website",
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
  `git clone ${REPOSITORY}`,
  "cd uptime-status",
  "bun install --frozen-lockfile",
  "bun run dev",
].join("\n");
