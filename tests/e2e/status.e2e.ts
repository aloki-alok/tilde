import { expect, type Page, type Route, test } from "@playwright/test";
import type { StatusSnapshot } from "../../packages/status-contract/src";

async function serve(page: Page, change: (snapshot: StatusSnapshot) => void) {
  const snapshot: StatusSnapshot = await (await page.request.get("/current.json")).json();
  snapshot.generatedAt = new Date().toISOString();
  snapshot.latestCheckAt = snapshot.generatedAt;
  change(snapshot);
  await page.route("**/current.json", (route: Route) => route.fulfill({ json: snapshot }));
  return snapshot;
}

const headline = (page: Page) => page.getByRole("heading", { level: 1 });

const situations = [
  ["operational", "operational", "All systems are operational"],
  ["planned", "operational", "All systems are operational"],
  ["maintenance", "maintenance", "Public API is under maintenance"],
  ["degraded", "degraded", "Public API is degraded"],
  ["outage", "outage", "There is an outage on Public API"],
  ["delayed", "unknown", "Status data is delayed"],
] as const;

test("every situation has its own headline, look and full history", async ({ page }) => {
  const backgrounds = new Map<string, string>();
  for (const [situation, look, title] of situations) {
    await page.goto(`/v/${situation}/`);
    await expect(headline(page)).toHaveText(title);
    await expect(page.locator("html")).toHaveAttribute("data-look", look);
    await expect(page.locator(".days")).toHaveCount(5);
    await expect(page.locator(".days i")).toHaveCount(450);
    await expect(page.locator("body")).not.toContainText(/\bdown\b/i);
    const colors = await page.request.get("/site-theme.css");
    backgrounds.set(look, (await colors.text()).split(`"${look}"`)[1].slice(0, 40));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()?.width,
    );
  }
  expect(new Set(backgrounds.values()).size).toBe(5);
});

test("the logo leads home and a disabled sign-up is not offered", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Example Service status home" })).toHaveAttribute(
    "href",
    "/",
  );
  await expect(page.getByRole("button", { name: "Get updates" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toContainText("All times in UTC");
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Website" }),
  ).toHaveAttribute("href", "https://example.com");
});

test("the legend names the four public states", async ({ page }) => {
  await page.goto("/v/operational/");
  await expect(page.locator(".legend > span")).toHaveText([
    /Operational/,
    /Degraded/,
    /Outage/,
    /Maintenance/,
  ]);
});

test("old addresses lead to the same record on the status page", async ({ page }) => {
  await page.goto("/history/");
  await expect(page).toHaveURL("/#past-incidents");
  await page.goto("/maintenance/");
  await expect(page).toHaveURL("/");
  for (const address of [
    "/incidents/elevated-api-latency/",
    "/incidents/?id=elevated-api-latency",
  ]) {
    await page.goto(address);
    await expect(page).toHaveURL("/#incident-elevated-api-latency");
    await expect(page.locator("#incident-elevated-api-latency")).toHaveAttribute("open", "");
  }
});

test("a past incident unfolds in place with a link that can be shared", async ({ page }) => {
  await page.goto("/v/operational/");
  const incident = page.locator("#incident-requests-failed-to-start");
  const answer = incident.getByText("Requests start normally again.");
  await expect(answer).toBeHidden();
  await incident.locator("summary").click();
  await expect(answer).toBeVisible();
  await expect(incident).toContainText("lasted 47 minutes");
  await expect(incident.locator(".timeline li strong")).toHaveText([
    "Resolved",
    "Identified",
    "Investigating",
  ]);
  await expect(page).toHaveURL(/\/v\/operational\/#incident-requests-failed-to-start$/);
  await incident.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(answer).toBeHidden();
  await expect(page).toHaveURL(/\/v\/operational\/$/);
});

test("a live refresh keeps an open incident open and shows a new outage", async ({ page }) => {
  const snapshot = await serve(page, (next) => {
    next.sourceRevision = "before-outage-0001";
  });
  await page.goto("/");
  await expect(headline(page)).toHaveText("All systems are operational");
  const incident = page.locator("#incident-elevated-api-latency");
  await incident.locator("summary").click();

  snapshot.sourceRevision = "after-outage-0002";
  snapshot.components[0].state = "major_outage";
  const resolved = snapshot.recentEvents[0];
  if (!("startedAt" in resolved)) throw new Error("Expected an incident");
  snapshot.activeIncidents = [
    {
      ...resolved,
      slug: "new-api-incident",
      title: "<img src=x> Requests are failing",
      state: "investigating",
      impact: "major_outage",
      resolvedAt: undefined,
      updates: [resolved.updates[0]],
    },
  ];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(headline(page)).toHaveText("There is an outage on Public API");
  await expect(page.locator("html")).toHaveAttribute("data-look", "outage");
  await expect(page.locator("#incident-new-api-incident h2")).toHaveText(
    "<img src=x> Requests are failing",
  );
  await expect(incident).toHaveAttribute("open", "");
});

test("old, broken and unreachable data never reads as healthy", async ({ page }) => {
  await serve(page, (snapshot) => {
    snapshot.sourceRevision = "stale-data-test-0001";
    snapshot.latestCheckAt = new Date(Date.now() - 10 * 60_000).toISOString();
    for (const component of snapshot.components) {
      component.latestObservedAt = snapshot.latestCheckAt;
      component.latency = null;
    }
    snapshot.components[0].history[0] = {
      ...snapshot.components[0].history[0],
      state: "unknown",
      uptime: null,
      downMinutes: 0,
    };
  });
  await page.goto("/");
  await expect(headline(page)).toHaveText("Status data is delayed");
  await expect(page.locator("[data-state]")).toHaveText(Array(5).fill("No data"));
  await expect(page.locator("[data-checked]")).toHaveText("Last checked 10 minutes ago.");
  await expect(page.locator(".legend")).toContainText("No data");
  await expect(page.locator("main")).not.toContainText("null");

  await page.clock.install({ time: Date.now() + 10 * 60_000 });
  await page.unrouteAll({ behavior: "wait" });
  await page.route("**/current.json", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("[data-checked]")).toContainText("Last checked");
  await page.clock.fastForward(5 * 60_000);
  await expect(headline(page)).toHaveText("Status data is delayed");
});

type Damage = (snapshot: StatusSnapshot) => void;
const damaged: Record<string, Damage> = {
  "a day with an unreadable date": (snapshot) => {
    snapshot.components[0].state = "major_outage";
    snapshot.components[1].history[3].date = "2026-09-07T00:00:00Z";
  },
  "only some of the services": (snapshot) => {
    snapshot.components = snapshot.components.slice(0, 1);
  },
  "a service from another site": (snapshot) => {
    Object.assign(snapshot.components[1], { slug: "someone-else", name: "Someone else" });
  },
};
for (const [name, damage] of Object.entries(damaged)) {
  test(`live data with ${name} is not shown and turns to no data`, async ({ page }) => {
    await page.clock.install();
    await serve(page, (snapshot) => {
      snapshot.sourceRevision = "damaged-data-test-0001";
      damage(snapshot);
    });
    await page.goto("/");
    await expect(page.locator("[data-checked]")).toContainText("Last checked");
    await expect(page.locator("[data-state]")).toHaveCount(5);
    await expect(page.locator("main")).not.toContainText("Someone else");
    await page.clock.fastForward(20 * 60_000);
    await expect(headline(page)).toHaveText("Status data is delayed");
    await expect(page.locator("[data-state]")).toHaveText(Array(5).fill("No data"));
  });
}

test("a refresh keeps the day a keyboard user is reading", async ({ page }) => {
  await serve(page, () => {});
  await page.goto("/");
  await expect(page.locator("[data-checked]")).toContainText("Last checked");
  const bar = page.locator(".days").first();
  await bar.focus();
  for (let step = 0; step < 6; step += 1) await page.keyboard.press("ArrowLeft");
  const day = await bar.getAttribute("aria-valuetext");
  await page.unrouteAll({ behavior: "wait" });
  await serve(page, (snapshot) => {
    snapshot.sourceRevision = "keyboard-refresh-0001";
    Object.assign(snapshot.components[0].history[89], {
      state: "major_outage",
      severity: "major",
      uptime: 97,
      downMinutes: 43,
    });
  });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(bar.locator("i").last()).toHaveClass(/mark-outage/);
  await expect(bar).toBeFocused();
  await expect(bar).toHaveAttribute("aria-valuetext", day ?? "");
  await expect(page.locator("#day-details")).toBeVisible();
});

test("a browser that blocks storage still shows live status", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("Access is denied", "SecurityError");
      },
    });
  });
  await serve(page, () => {});
  await page.goto("/");
  await expect(page.locator("[data-checked]")).toContainText("Last checked");
  const control = page.locator("[data-motion]");
  await control.press("Enter");
  await expect(control).toHaveText("Play animation");
});

test("a visitor can pause the moving art, and it stays paused", async ({ page }) => {
  await page.goto("/v/operational/");
  const picture = async () => {
    const hero = page.locator("[data-hero]");
    await hero.scrollIntoViewIfNeeded();
    return hero.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL().slice(-4_000));
  };
  const first = await picture();
  await expect.poll(picture).not.toBe(first);
  const control = page.locator("[data-motion]");
  await expect(control).toHaveText("Pause animation");
  await control.press("Enter");
  await expect(control).toHaveText("Play animation");
  await picture();
  await page.waitForTimeout(300);
  const still = await picture();
  await page.waitForTimeout(300);
  expect(await picture()).toBe(still);
  await page.reload();
  await expect(control).toHaveText("Play animation");
  await control.press("Enter");
  const moving = await picture();
  await expect.poll(picture).not.toBe(moving);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(control).toBeHidden();
});

test("a damaged link still loads the live status", async ({ page }) => {
  await serve(page, () => {});
  await page.goto("/#%");
  await expect(headline(page)).toHaveText("All systems are operational");
  await expect(page.locator("[data-checked]")).toContainText("Last checked");
});

test("day details work with a pointer and a keyboard", async ({ page }, testInfo) => {
  await page.goto("/v/outage/");
  const bar = page.locator(".days").first();
  const tooltip = page.locator("#day-details");
  await bar.scrollIntoViewIfNeeded();
  const box = await bar.boundingBox();
  if (!box) throw new Error("The history bar has no size");
  const last = { position: { x: box.width - 1, y: 10 } };
  if (testInfo.project.name === "mobile-chromium") await bar.tap(last);
  else await bar.hover(last);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Sep 7, 2026 (UTC)");
  await expect(tooltip).toContainText("Outage for about 41 minutes, 97.153% uptime");

  await bar.focus();
  await page.keyboard.press("Home");
  await expect(bar).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("ArrowRight");
  await expect(bar).toHaveAttribute("aria-valuenow", "2");
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
});

test("uptime shows three decimals and never rounds up to 100%", async ({ page }) => {
  await serve(page, (snapshot) => {
    snapshot.sourceRevision = "uptime-label-test-0001";
    const setUptime = (component: StatusSnapshot["components"][number], uptime: number | null) => {
      component.history = component.history.map((day, index) => ({
        ...day,
        state: "operational" as const,
        uptime: index === 0 ? uptime : 100,
        downMinutes: 0,
      }));
    };
    setUptime(snapshot.components[0], 99.55);
    setUptime(snapshot.components[1], 99.99);
    setUptime(snapshot.components[2], null);
  });
  await page.goto("/");
  await expect(page.locator("[data-uptime]").nth(0)).toHaveText("99.995%");
  await expect(page.locator("[data-uptime]").nth(1)).toHaveText("99.999%");
  await expect(page.locator("[data-uptime]").nth(2)).toHaveText("100%");
});

test("core status content is present in the server response", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("All systems are operational");
  expect(html).toContain("Public API");
  expect(html).toContain("Past incidents");
  expect(html).not.toContain("monitorRef");
  expect(html).not.toContain("sourceId");
});

test("subscription outcome routes remain clear without client JavaScript", async ({ page }) => {
  const outcomes = [
    ["confirmed", "Subscription confirmed"],
    ["expired", "Confirmation link expired"],
    ["invalid", "Confirmation link unavailable"],
    ["unsubscribe", "Stop status emails?"],
    ["unsubscribed", "Status emails stopped"],
    ["unsubscribe-invalid", "Unsubscribe link unavailable"],
  ] as const;
  for (const [route, heading] of outcomes) {
    await page.goto(`/subscriptions/${route}/`);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("link", { name: "Return to current status" })).toHaveAttribute(
      "href",
      "/",
    );
  }
});

test("a validated live snapshot updates response values and chart points", async ({
  page,
  request,
}) => {
  const snapshot = await (await request.get("/current.json")).json();
  const now = new Date(Date.now() + 30_000).toISOString();
  snapshot.generatedAt = now;
  snapshot.latestCheckAt = now;
  snapshot.sourceRevision = "live-refresh-test-0001";
  snapshot.components[0].latency.at(-1).avgMs = 333;
  snapshot.components[0].latency.at(-1).sampleCount = 4;
  const expectedChecks = snapshot.components[0].latency.reduce(
    (sum: number, point: { sampleCount: number }) => sum + point.sampleCount,
    0,
  );
  const expectedAverage = Math.round(
    snapshot.components[0].latency.reduce(
      (sum: number, point: { avgMs: number; sampleCount: number }) =>
        sum + point.avgMs * point.sampleCount,
      0,
    ) / expectedChecks,
  );

  await page.route("**/current.json", (route) => route.fulfill({ json: snapshot }));
  await page.goto("/");

  const apiLatency = page.locator('[data-latency-slug="public-api"]');
  await expect(apiLatency.locator("[data-latency-now]")).toHaveText("333 ms");
  await expect(apiLatency.locator("[data-latency-count]")).toHaveText(String(expectedChecks));
  await expect(apiLatency.locator("[data-latency-average]")).toHaveText(`${expectedAverage} ms`);
  await apiLatency.locator("[data-latency-interaction]").focus();
  await expect(apiLatency.locator("[data-latency-tooltip]")).toBeVisible();
  await expect(apiLatency.locator("[data-latency-tooltip-value]")).toHaveText("333 ms");
  await expect(page.locator("[data-status-root]")).toHaveAttribute(
    "data-source-revision",
    "live-refresh-test-0001",
  );
});

test("latency charts expose exact samples to pointer and keyboard users", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  const card = page.locator("[data-latency-slug]").first();
  const interaction = card.locator("[data-latency-interaction]");
  const tooltip = card.locator("[data-latency-tooltip]");
  const announcement = card.locator("[data-latency-announcement]");
  const points = JSON.parse((await interaction.getAttribute("data-chart-points")) ?? "[]");
  const latest = points.at(-1);
  const previous = points.at(-2);

  await interaction.focus();
  await expect(tooltip).toBeVisible();
  await expect(interaction).toHaveAttribute("data-selected-at", latest.observedAt);
  await expect(card.locator("[data-latency-tooltip-value]")).toHaveText(`${latest.avgMs} ms`);
  await expect(card.locator("[data-latency-tooltip-samples]")).toContainText("1 check");
  await expect(announcement).toContainText(`${latest.avgMs} ms`);
  await expect(announcement).toHaveCSS("clip-path", "inset(50%)");
  const announcementBox = await announcement.boundingBox();
  expect(announcementBox?.width).toBeLessThanOrEqual(1);
  expect(announcementBox?.height).toBeLessThanOrEqual(1);

  await page.keyboard.press("ArrowLeft");
  await expect(interaction).toHaveAttribute("data-selected-at", previous.observedAt);
  await expect(announcement).toContainText(`${previous.avgMs} ms`);
  await page.keyboard.press("End");
  await expect(interaction).toHaveAttribute("data-selected-at", latest.observedAt);
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();

  const box = await interaction.boundingBox();
  if (!box) throw new Error("Expected a measurable latency chart");
  if (testInfo.project.name !== "mobile-chromium") {
    await interaction.hover({ position: { x: 2, y: box.height / 2 } });
    await expect(tooltip).toBeVisible();
    await expect(interaction).toHaveAttribute("data-selected-at", points[0].observedAt);
    await page.mouse.move(box.x - 10, box.y - 10);
    await expect(tooltip).toBeHidden();
  }

  if (testInfo.project.name === "mobile-chromium")
    await interaction.tap({ position: { x: 2, y: box.height / 2 } });
  else await interaction.hover({ position: { x: 2, y: box.height / 2 } });
  await expect(tooltip).toBeVisible();
  await interaction.dispatchEvent("pointercancel", { pointerType: "touch" });
  await expect(tooltip).toBeHidden();

  await interaction.evaluate((element: HTMLButtonElement) => element.blur());
  await interaction.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(tooltip).toBeHidden();

  if (testInfo.project.name === "mobile-chromium")
    await interaction.tap({ position: { x: 2, y: box.height / 2 } });
  else await interaction.hover({ position: { x: 2, y: box.height / 2 } });
  await expect(tooltip).toBeVisible();
  const tooltipBox = await tooltip.boundingBox();
  if (!tooltipBox) throw new Error("Expected a measurable latency tooltip");
  expect(tooltipBox.x).toBeGreaterThanOrEqual(0);
  expect(tooltipBox.x + tooltipBox.width).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
  await headline(page).click();
  await expect(tooltip).toBeHidden();
});

test("latency charts leave missing minute buckets visibly disconnected", async ({
  page,
  request,
}) => {
  const snapshot = await (await request.get("/current.json")).json();
  const now = new Date(Date.now() + 30_000).toISOString();
  snapshot.generatedAt = now;
  snapshot.latestCheckAt = now;
  snapshot.sourceRevision = "latency-gap-test-0001";
  snapshot.components[0].latency.splice(30, 1);

  await page.route("**/current.json", (route) => route.fulfill({ json: snapshot }));
  await page.goto("/");

  const card = page.locator('[data-latency-slug="public-api"]');
  await expect(card.locator("[data-chart-segment]")).toHaveCount(2);
});

test("a single latency point replaces older geometry and remains inspectable", async ({
  page,
  request,
}) => {
  const snapshot = await (await request.get("/current.json")).json();
  const now = new Date(Date.now() + 30_000).toISOString();
  const point = { ...snapshot.components[0].latency.at(-1), avgMs: 287, sampleCount: 3 };
  snapshot.generatedAt = now;
  snapshot.latestCheckAt = now;
  snapshot.sourceRevision = "single-latency-point-test-0001";
  snapshot.components[0].latestObservedAt = now;
  snapshot.components[0].latency = [point];

  await page.route("**/current.json", (route) => route.fulfill({ json: snapshot }));
  await page.goto("/");

  const card = page.locator('[data-latency-slug="public-api"]');
  await expect(card.locator("[data-chart-segment]")).toHaveCount(1);
  await expect(card.locator(".chart-sample")).toHaveCount(1);
  await expect(card.locator("[data-latency-count]")).toHaveText("3");
  await card.locator("[data-latency-interaction]").focus();
  await expect(card.locator("[data-latency-tooltip-value]")).toHaveText("287 ms");
  await expect(card.locator("[data-latency-tooltip-samples]")).toHaveText("3 checks");
});

test("latency summaries exclude valid observations outside the latest 60-minute window", async ({
  page,
  request,
}) => {
  const snapshot = await (await request.get("/current.json")).json();
  const latency = snapshot.components[0].latency;
  const latestObservedAt = snapshot.components[0].latestObservedAt;
  const endBucket = Math.floor(Date.parse(latestObservedAt) / 60_000) * 60_000;
  const windowStart = endBucket - 59 * 60_000;
  const visible = latency.filter(
    (point: { observedAt: string }) =>
      Date.parse(point.observedAt) >= windowStart &&
      Date.parse(point.observedAt) <= Date.parse(latestObservedAt),
  );
  const oldPoint = {
    observedAt: new Date(windowStart - 60_000).toISOString(),
    avgMs: 999,
    sampleCount: 50,
  };
  snapshot.sourceRevision = "latency-window-test-0001";
  snapshot.components[0].latency = [oldPoint, ...latency];

  await page.route("**/current.json", (route) => route.fulfill({ json: snapshot }));
  await page.goto("/");

  const card = page.locator('[data-latency-slug="public-api"]');
  const interaction = card.locator("[data-latency-interaction]");
  const renderedPoints = JSON.parse((await interaction.getAttribute("data-chart-points")) ?? "[]");
  const expectedChecks = visible.reduce(
    (sum: number, point: { sampleCount: number }) => sum + point.sampleCount,
    0,
  );
  expect(renderedPoints).toHaveLength(visible.length);
  expect(renderedPoints).not.toContainEqual(expect.objectContaining({ avgMs: 999 }));
  await expect(card.locator("[data-latency-count]")).toHaveText(String(expectedChecks));
});

test("an invalid latency sequence cannot replace the last valid graph", async ({
  page,
  request,
}) => {
  const initial = await (await request.get("/current.json")).json();
  const invalid = structuredClone(initial);
  invalid.generatedAt = new Date(Date.now() + 30_000).toISOString();
  invalid.latestCheckAt = invalid.generatedAt;
  invalid.sourceRevision = "invalid-latency-order-test-0001";
  invalid.components[0].latency[1].observedAt = invalid.components[0].latency[0].observedAt;
  invalid.components[0].latency.at(-1).avgMs = 999;

  await page.route("**/current.json", (route) => route.fulfill({ json: invalid }));
  await page.goto("/");

  const root = page.locator("[data-status-root]");
  const card = page.locator('[data-latency-slug="public-api"]');
  await expect(root).not.toHaveAttribute("data-source-revision", invalid.sourceRevision);
  await expect(card.locator("[data-latency-now]")).not.toHaveText("999 ms");
});

test("latency payloads reject future component observations and unbounded series", async ({
  page,
  request,
}) => {
  const initial = await (await request.get("/current.json")).json();
  const afterLatest = structuredClone(initial);
  const latestObservedAt = Date.parse(afterLatest.components[0].latestObservedAt);
  afterLatest.generatedAt = new Date(latestObservedAt + 2_000).toISOString();
  afterLatest.latestCheckAt = afterLatest.generatedAt;
  afterLatest.sourceRevision = "latency-after-component-test-0001";
  afterLatest.components[0].latency.at(-1).observedAt = new Date(
    latestObservedAt + 1_000,
  ).toISOString();

  const oversized = structuredClone(initial);
  const now = Date.now() + 30_000;
  oversized.generatedAt = new Date(now).toISOString();
  oversized.latestCheckAt = oversized.generatedAt;
  oversized.sourceRevision = "latency-series-limit-test-0001";
  oversized.components[0].latestObservedAt = oversized.generatedAt;
  const template = oversized.components[0].latency.at(-1);
  oversized.components[0].latency = Array.from({ length: 121 }, (_, index) => ({
    ...template,
    observedAt: new Date(now - (120 - index) * 1_000).toISOString(),
  }));

  for (const invalid of [afterLatest, oversized]) {
    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/current.json", (route) => route.fulfill({ json: invalid }));
    await page.goto("/");
    await expect(page.locator("[data-status-root]")).not.toHaveAttribute(
      "data-source-revision",
      invalid.sourceRevision,
    );
  }
});

test("live latency refresh keeps, replaces, clears, and restores graph selection safely", async ({
  page,
  request,
}) => {
  let live = await (await request.get("/current.json")).json();
  live.sourceRevision = "latency-selection-initial-0001";
  await page.route("**/current.json", (route) => route.fulfill({ json: live }));
  await page.goto("/");

  const root = page.locator("[data-status-root]");
  const card = page.locator('[data-latency-slug="public-api"]');
  const interaction = card.locator("[data-latency-interaction]");
  const tooltip = card.locator("[data-latency-tooltip]");
  const announcement = card.locator("[data-latency-announcement]");
  await expect(root).toHaveAttribute("data-source-revision", live.sourceRevision);
  await interaction.focus();
  await page.keyboard.press("ArrowLeft");
  const selectedAt = await interaction.getAttribute("data-selected-at");
  if (!selectedAt) throw new Error("Expected a selected latency observation");

  const retained = structuredClone(live);
  retained.sourceRevision = "latency-selection-retained-0002";
  const retainedPoint = retained.components[0].latency.find(
    (point: { observedAt: string }) => point.observedAt === selectedAt,
  );
  if (!retainedPoint) throw new Error("Expected the selected observation in the next revision");
  retainedPoint.avgMs = 444;
  live = retained;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(root).toHaveAttribute("data-source-revision", retained.sourceRevision);
  await expect(interaction).toHaveAttribute("data-selected-at", selectedAt);
  await expect(card.locator("[data-latency-tooltip-value]")).toHaveText("444 ms");

  const removed = structuredClone(retained);
  removed.sourceRevision = "latency-selection-replaced-0003";
  removed.components[0].latency = removed.components[0].latency.filter(
    (point: { observedAt: string }) => point.observedAt !== selectedAt,
  );
  const replacement = removed.components[0].latency.at(-1);
  live = removed;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(root).toHaveAttribute("data-source-revision", removed.sourceRevision);
  await expect(interaction).toHaveAttribute("data-selected-at", replacement.observedAt);
  await expect(announcement).toContainText(`${replacement.avgMs} ms`);

  const empty = structuredClone(removed);
  empty.sourceRevision = "latency-selection-empty-0004";
  empty.components[0].latency = [
    {
      observedAt: new Date(
        Date.parse(empty.components[0].latestObservedAt) - 61 * 60_000,
      ).toISOString(),
      avgMs: 90,
      sampleCount: 1,
    },
  ];
  live = empty;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(root).toHaveAttribute("data-source-revision", empty.sourceRevision);
  await expect(card).toBeHidden();
  await expect(tooltip).toBeHidden();
  await expect(interaction).not.toHaveAttribute("data-selected-at", /.+/);

  const restored = structuredClone(removed);
  restored.sourceRevision = "latency-selection-restored-0005";
  live = restored;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(root).toHaveAttribute("data-source-revision", restored.sourceRevision);
  await expect(card).toBeVisible();
  await expect(interaction).not.toHaveAttribute("data-selected-at", /.+/);
  await interaction.focus();
  await expect(interaction).toHaveAttribute("data-selected-at", replacement.observedAt);
});
