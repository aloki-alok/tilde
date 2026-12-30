import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, devices } from "@playwright/test";
import siteConfig from "../examples/email-updates.config.json";
import type { SiteConfig } from "../packages/domain/src";
import { type MailEvent, renderStatusMail } from "../packages/email/src";
import { captureChanges } from "./capture-changes";

const root = resolve(import.meta.dir, "..");
const output = resolve(root, process.argv[2] ?? "docs/assets");
const port = Number(process.env.STATUS_SCREENSHOT_PORT ?? 4361);
const base = `http://127.0.0.1:${port}`;
const timezoneId = "America/New_York";
const situations = ["operational", "planned", "maintenance", "degraded", "outage", "delayed"];

const notice = {
  affectedServices: ["Public API"],
  startedAt: "2026-09-07T09:19:00Z",
  updates: [
    {
      label: "Investigating",
      message: "Most requests fail with an error. We are looking for the cause.",
      publishedAt: "2026-09-07T09:22:00Z",
    },
    {
      label: "Identified",
      message: "We found the cause and are applying the fix.",
      publishedAt: "2026-09-07T09:48:00Z",
    },
  ],
};
const fixed = {
  label: "Resolved",
  message: "Requests work normally again. We are watching to be sure.",
  publishedAt: "2026-09-07T10:19:00Z",
};
const mails: Record<string, MailEvent> = {
  confirm: {
    kind: "confirmation",
    eventId: "confirm-1",
    token: "token",
    expiresAt: "2026-09-07T11:00:00Z",
  },
  outage: {
    ...notice,
    kind: "incident",
    eventId: "outage-1",
    impact: "major_outage",
    title: "Requests are failing",
    message: notice.updates[1].message,
    publishedAt: notice.updates[1].publishedAt,
  },
  fixed: {
    ...notice,
    kind: "resolved",
    eventId: "fixed-1",
    title: "Requests are failing",
    message: fixed.message,
    publishedAt: fixed.publishedAt,
    updates: [...notice.updates, fixed],
  },
  maintenance: {
    kind: "maintenance",
    eventId: "maintenance-1",
    title: "Infrastructure capacity update",
    message: "Some requests may take a few seconds longer during the change.",
    startsAt: "2026-09-10T10:00:00Z",
    endsAt: "2026-09-10T10:45:00Z",
    publishedAt: "2026-09-07T10:00:00Z",
    affectedServices: ["Public API"],
  },
};

mkdirSync(output, { recursive: true });
const server = Bun.spawn(
  ["bunx", "astro", "dev", "--host", "127.0.0.1", "--port", String(port), "--ignore-lock"],
  {
    cwd: resolve(root, "apps/web"),
    env: {
      ...process.env,
      ASTRO_DEV_BACKGROUND: "0",
      STATUS_SITE_CONFIG: resolve(root, "examples/email-updates.config.json"),
    },
    stderr: "inherit",
    stdout: "ignore",
  },
);

async function waitForServer() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const ready = await fetch(`${base}/v/operational/`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) return;
    await Bun.sleep(250);
  }
  throw new Error("The preview server did not start");
}

try {
  await waitForServer();
  const browser = await chromium.launch();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 860 }, timezoneId });
  const phone = await browser.newPage({
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    timezoneId,
  });
  const problems: string[] = [];
  for (const page of [desktop, phone])
    page.on("pageerror", (error) => problems.push(error.message));
  await desktop.route("**/api/v1/subscriptions", (route) => route.fulfill({ status: 202 }));

  const shoot = async (page: typeof desktop, name: string, fullPage = false) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: resolve(output, `${name}.png`), fullPage });
  };

  const onDesktop = async () => {
    for (const situation of situations) {
      await desktop.goto(`${base}/v/${situation}/`);
      await shoot(desktop, `status-${situation}`);
    }
    await desktop.goto(`${base}/v/operational/#incident-requests-failed-to-start`);
    await desktop
      .getByRole("heading", { name: "Past incidents" })
      .evaluate((heading) =>
        window.scrollTo(0, heading.getBoundingClientRect().top + scrollY - 40),
      );
    await shoot(desktop, "past-incident");
    await desktop.goto(`${base}/v/operational/`);
    await desktop.getByRole("button", { name: "Get updates" }).click();
    await desktop.getByLabel("Email address").fill("you@example.com");
    await shoot(desktop, "sign-up");
    await desktop.getByRole("button", { name: "Send me updates" }).click();
    await desktop.getByRole("heading", { name: "Check your inbox" }).waitFor();
    await desktop.waitForTimeout(600);
    await shoot(desktop, "sign-up-sent");
  };
  const onMail = async () => {
    const page = await browser.newPage({ viewport: { width: 640, height: 820 } });
    for (const [name, event] of Object.entries(mails)) {
      const mail = renderStatusMail({
        site: siteConfig as SiteConfig,
        recipient: "you@example.com",
        publicBaseUrl: "https://status.example.com",
        unsubscribeToken: event.kind === "confirmation" ? undefined : "token",
        deliveryId: `delivery-${name}`,
        event,
      });
      await page.setContent(mail.html);
      await page.screenshot({ path: resolve(output, `email-${name}.png`) });
    }
  };
  const onPhone = async () => {
    for (const situation of ["operational", "outage"]) {
      await phone.goto(`${base}/v/${situation}/`);
      await shoot(phone, `phone-${situation}`);
    }
  };
  await Promise.all([
    onDesktop(),
    onPhone(),
    onMail(),
    captureChanges(browser, base, resolve(output, "status-changes.webp")),
  ]);
  await browser.close();
  if (problems.length > 0) throw new Error(problems.join("\n"));
} finally {
  server.kill();
}
console.log(`Screenshots saved in ${output}`);
