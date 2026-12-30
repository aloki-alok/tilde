import type { SiteConfig, StatusSnapshot } from "@uptime-status/domain";
import { renderStatusMail } from "@uptime-status/email";
import { LOOK_NAMES, pagePalette } from "@uptime-status/look";
import { previewStatus } from "@uptime-status/web/lib/previews.ts";
import { renderNotices, renderPast, renderServices } from "@uptime-status/web/lib/render.ts";
import { siteView } from "@uptime-status/web/lib/view.ts";
import mailExample from "../../../../examples/email-updates.config.json";
import example from "../../../../examples/status.config.json";

const site = example as SiteConfig;
const view = siteView(site);
const DAY = "2026-09-07T";

const inSection = (html: string) =>
  html.replace(/<(\/?)h3/g, "<$1h4").replace(/<(\/?)h2/g, "<$1h3");
const firstServices = (snapshot: StatusSnapshot, count: number) => ({
  ...snapshot,
  components: snapshot.components.slice(0, count),
});

const outage = previewStatus(site, "outage").snapshot;
const degraded = previewStatus(site, "degraded").snapshot;
const healthy = previewStatus(site, "operational").snapshot;
const [incident] = outage.activeIncidents;
const resolved: StatusSnapshot["recentEvents"][number] = {
  ...incident,
  slug: "requests-failing",
  state: "resolved",
  resolvedAt: `${DAY}10:19:00.000Z`,
  updates: [
    ...incident.updates,
    {
      id: "requests-failing-resolved",
      state: "resolved",
      message:
        "Requests work normally again. A bad release caused this. Each release now gets a test with real traffic first.",
      publishedAt: `${DAY}10:19:00.000Z`,
    },
  ],
};

export const degradedRows = inSection(renderServices(firstServices(degraded, 3), view, true));
export const outageNotice = inSection(
  renderNotices(
    { ...outage, activeIncidents: [{ ...incident, updates: incident.updates.slice(0, 1) }] },
    view,
  ),
);
export const record = inSection(renderPast({ ...healthy, recentEvents: [resolved] }, view)).replace(
  "<details ",
  "<details open ",
);
export const ninetyDays = inSection(renderServices(healthy, view, true));

export const outageMail = renderStatusMail({
  site: mailExample as SiteConfig,
  recipient: "you@example.com",
  publicBaseUrl: "https://status.example.com",
  unsubscribeToken: "example",
  deliveryId: "example",
  event: {
    kind: "incident",
    eventId: "story",
    slug: incident.slug,
    title: incident.title,
    message: incident.updates[0].message,
    publishedAt: incident.updates[0].publishedAt,
    startedAt: incident.startedAt,
    impact: incident.impact,
    affectedServices: ["Public API"],
  },
}).html;

export const lookStyles = LOOK_NAMES.map((look) => {
  const palette = pagePalette(site.presentation.semanticColors, look);
  const marks = LOOK_NAMES.map((name) => `--${name}:${palette.marks[name]}`).join(";");
  return `[data-look="${look}"]{--background:${palette.background};--ink:${palette.ink};--soft:${palette.soft};--dim:${palette.dim};--line:${palette.line};${marks}}`;
}).join("");
export const themeColor = pagePalette(site.presentation.semanticColors, "operational").background;
