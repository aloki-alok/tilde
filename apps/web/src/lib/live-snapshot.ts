import type { StatusSnapshot } from "@uptime-status/domain";

const MAX_LATENCY_MS = 3_600_000;
const MAX_SAMPLES_PER_POINT = 10_000;
const HISTORY_DAYS = 90;
const states = new Set([
  "operational",
  "degraded",
  "partial_outage",
  "major_outage",
  "maintenance",
  "unknown",
]);
const incidentStates = new Set(["investigating", "identified", "monitoring", "resolved"]);
const incidentImpacts = new Set(["degraded", "partial_outage", "major_outage"]);
const maintenanceStates = new Set(["scheduled", "active", "verifying", "completed", "cancelled"]);

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isTimestamp = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const isSlug = (value: unknown) => typeof value === "string" && /^[a-z0-9-]+$/.test(value);
const isOneOf = (value: unknown, allowed: Set<string>) =>
  typeof value === "string" && allowed.has(value);
const isNumberUpTo = (value: unknown, limit: number): value is number =>
  typeof value === "number" && value >= 0 && value <= limit;
const every = (value: unknown, check: (item: unknown) => boolean): value is unknown[] =>
  Array.isArray(value) && value.every(check);

const hasEventFields = (event: Fields, updateStates: Set<string>) =>
  isSlug(event.slug) &&
  typeof event.title === "string" &&
  isOneOf(event.state, updateStates) &&
  every(event.affectedComponents, (slug) => typeof slug === "string") &&
  every(
    event.updates,
    (update) =>
      isRecord(update) &&
      isOneOf(update.state, updateStates) &&
      typeof update.message === "string" &&
      isTimestamp(update.publishedAt),
  );

const isIncident = (event: unknown) =>
  isRecord(event) &&
  hasEventFields(event, incidentStates) &&
  isOneOf(event.impact, incidentImpacts) &&
  isTimestamp(event.startedAt) &&
  (event.resolvedAt === undefined || isTimestamp(event.resolvedAt));

const isMaintenance = (event: unknown) =>
  isRecord(event) &&
  hasEventFields(event, maintenanceStates) &&
  typeof event.expectedImpact === "string" &&
  isTimestamp(event.startsAt) &&
  isTimestamp(event.endsAt) &&
  Date.parse(event.startsAt) < Date.parse(event.endsAt);

const isDay = (day: unknown) =>
  isRecord(day) &&
  isTimestamp(day.date) &&
  /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
  isOneOf(day.state, states) &&
  isNumberUpTo(day.downMinutes, 1440) &&
  (day.uptime === null || isNumberUpTo(day.uptime, 100));

const isInDateOrder = (days: unknown[]) =>
  days.every(
    (day, index) =>
      index === 0 || String((days[index - 1] as Fields).date) < String((day as Fields).date),
  );

function isLatency(value: unknown, latest: number) {
  if (value === null) return true;
  if (!Array.isArray(value) || value.length < 1 || value.length > 120) return false;
  let previous = Number.NEGATIVE_INFINITY;
  return value.every((point) => {
    if (!isRecord(point) || !isTimestamp(point.observedAt)) return false;
    const observedAt = Date.parse(point.observedAt);
    const ordered = observedAt > previous && observedAt <= latest;
    previous = observedAt;
    return (
      ordered &&
      isNumberUpTo(point.avgMs, MAX_LATENCY_MS) &&
      Number.isSafeInteger(point.sampleCount) &&
      isNumberUpTo(point.sampleCount, MAX_SAMPLES_PER_POINT) &&
      point.sampleCount >= 1
    );
  });
}

const isComponent = (component: unknown, generatedAt: number) =>
  isRecord(component) &&
  isSlug(component.slug) &&
  typeof component.name === "string" &&
  typeof component.group === "string" &&
  isOneOf(component.state, states) &&
  isTimestamp(component.latestObservedAt) &&
  Date.parse(component.latestObservedAt) <= generatedAt &&
  every(component.history, isDay) &&
  component.history.length === HISTORY_DAYS &&
  isInDateOrder(component.history) &&
  isLatency(component.latency, Date.parse(component.latestObservedAt));

export function isLiveSnapshot(value: unknown, expectedSlugs: string[]): value is StatusSnapshot {
  if (!isRecord(value) || value.schemaVersion !== "1.0.0") return false;
  if (!isTimestamp(value.generatedAt) || !isTimestamp(value.latestCheckAt)) return false;
  if (typeof value.sourceRevision !== "string" || value.sourceRevision.length < 8) return false;
  const generatedAt = Date.parse(value.generatedAt);
  if (!every(value.components, (component) => isComponent(component, generatedAt))) return false;
  const slugs = value.components.map((component) => (component as Fields).slug);
  return (
    slugs.length === expectedSlugs.length &&
    expectedSlugs.every((slug) => slugs.includes(slug)) &&
    every(value.activeIncidents, isIncident) &&
    every(value.scheduledMaintenance, isMaintenance) &&
    every(value.recentEvents, (event) => isIncident(event) || isMaintenance(event))
  );
}
