import { createStatusFixture, type SiteConfig, type StatusSnapshot } from "@uptime-status/domain";

export const previewSituations = [
  "operational",
  "planned",
  "maintenance",
  "degraded",
  "outage",
  "delayed",
] as const;
export type PreviewSituation = (typeof previewSituations)[number];

const PREVIEW_TIME = "2026-09-07T10:00:00.000Z";
const at = (minutes: number) => new Date(Date.parse(PREVIEW_TIME) + minutes * 60_000).toISOString();

type Event = StatusSnapshot["recentEvents"][number];

const pastIncident = (component: string): Event => ({
  slug: "requests-failed-to-start",
  revision: 3,
  title: "Some requests failed to start",
  state: "resolved",
  impact: "partial_outage",
  affectedComponents: [component],
  startedAt: at(-9_000),
  resolvedAt: at(-8_953),
  updates: [
    {
      id: "failed-investigating",
      state: "investigating",
      message: "Some requests fail with an error. We are looking for the cause.",
      publishedAt: at(-8_996),
    },
    {
      id: "failed-identified",
      state: "identified",
      message: "A full disk stopped new requests. We are adding space.",
      publishedAt: at(-8_975),
    },
    {
      id: "failed-resolved",
      state: "resolved",
      message: "Requests start normally again. We added an alert that fires before a disk fills.",
      publishedAt: at(-8_953),
    },
  ],
});

const pastMaintenance = (component: string, timeZone: string): Event => ({
  slug: "database-upgrade",
  revision: 2,
  title: "Database upgrade",
  state: "completed",
  expectedImpact: "Pages may load slowly for a few minutes.",
  affectedComponents: [component],
  startsAt: at(-26_000),
  endsAt: at(-25_880),
  sourceTimeZone: timeZone,
  updates: [
    {
      id: "upgrade-scheduled",
      state: "scheduled",
      message: "We will upgrade the database in this window.",
      publishedAt: at(-30_000),
    },
    {
      id: "upgrade-completed",
      state: "completed",
      message: "The upgrade finished and every check passed.",
      publishedAt: at(-25_900),
    },
  ],
});

function pastEvents(site: SiteConfig) {
  const [first, second = first] = site.components.map((component) => component.componentId);
  return [pastIncident(first), pastMaintenance(second, site.timeZone)];
}

type Maintenance = StatusSnapshot["scheduledMaintenance"][number];

const underWay = (planned: Maintenance): Maintenance => ({
  ...planned,
  state: "active",
  startsAt: at(-20),
  endsAt: at(25),
  updates: [
    { ...planned.updates[0], publishedAt: at(-2_880) },
    {
      id: "maintenance-active",
      state: "active",
      message: "The work has started. Requests still go through.",
      publishedAt: at(-20),
    },
  ],
});

const openIncident = (
  situation: "degraded" | "outage",
  component: string,
): StatusSnapshot["activeIncidents"][number] => {
  const outage = situation === "outage";
  return {
    slug: `current-${situation}`,
    revision: 2,
    title: outage ? "Requests are failing" : "Requests are slower than usual",
    state: "identified",
    impact: outage ? "major_outage" : "degraded",
    affectedComponents: [component],
    startedAt: at(-41),
    updates: [
      {
        id: `${situation}-investigating`,
        state: "investigating",
        message: outage
          ? "Most requests fail with an error. We are looking for the cause."
          : "Requests take a few seconds longer than usual. We are looking for the cause.",
        publishedAt: at(-38),
      },
      {
        id: `${situation}-identified`,
        state: "identified",
        message: "We found the cause and are applying the fix.",
        publishedAt: at(-12),
      },
    ],
  };
};

export function previewStatus(site: SiteConfig, situation: PreviewSituation) {
  const snapshot = createStatusFixture({ site, generatedAt: PREVIEW_TIME });
  const affected = snapshot.components[0];
  const today = affected.history.length - 1;
  const [planned] = snapshot.scheduledMaintenance;
  snapshot.recentEvents = pastEvents(site);
  snapshot.scheduledMaintenance = [];
  const setToday = (day: Partial<(typeof affected.history)[number]>) => {
    affected.history[today] = { ...affected.history[today], ...day };
  };
  setToday({ state: "operational", severity: "none", uptime: 100, downMinutes: 0 });
  affected.history[today - 6] = {
    ...affected.history[today - 6],
    state: "partial_outage",
    severity: "major",
    uptime: 96.736,
    downMinutes: 47,
  };

  if (situation === "planned") snapshot.scheduledMaintenance = [planned];
  if (situation === "maintenance") {
    affected.state = "maintenance";
    setToday({ state: "maintenance" });
    snapshot.scheduledMaintenance = [underWay(planned)];
  }
  if (situation === "degraded" || situation === "outage") {
    const outage = situation === "outage";
    affected.state = outage ? "major_outage" : "degraded";
    setToday(
      outage
        ? { state: "major_outage", severity: "major", uptime: 97.153, downMinutes: 41 }
        : { state: "degraded", severity: "minor", uptime: 99.4, downMinutes: 8.6 },
    );
    snapshot.activeIncidents = [openIncident(situation, affected.slug)];
  }
  return { snapshot, now: situation === "delayed" ? at(45) : PREVIEW_TIME };
}
