import type { StatusSnapshot } from "@uptime-status/domain";
import { deriveOverallStatus } from "@uptime-status/domain/truth";
import { type LookName, lookFor } from "@uptime-status/look";
import type { SiteView } from "./view";

const FUTURE_SKEW_MS = 60_000;

const copyKey = {
  operational: "operational",
  degraded: "degraded",
  partial_outage: "partialOutage",
  major_outage: "majorOutage",
  maintenance: "maintenance",
  unknown: "unknown",
} as const;

const sentence: Partial<Record<LookName, (name: string) => string>> = {
  degraded: (name) => `${name} is degraded`,
  outage: (name) => `There is an outage on ${name}`,
  maintenance: (name) => `${name} is under maintenance`,
};

export type Current = { look: LookName; headline: string };

export function isCurrent(snapshot: StatusSnapshot, view: SiteView, now: number) {
  const generated = Date.parse(snapshot.generatedAt);
  const checked = Date.parse(snapshot.latestCheckAt);
  return (
    checked <= generated &&
    generated <= now + FUTURE_SKEW_MS &&
    now - checked <= view.staleAfterSeconds * 1000
  );
}

export function currentStatus(snapshot: StatusSnapshot, view: SiteView, now: number): Current {
  const state = deriveOverallStatus({
    isFresh: isCurrent(snapshot, view, now),
    componentStates: snapshot.components.map((component) => component.state),
    activeIncidents: snapshot.activeIncidents,
    scheduledMaintenance: snapshot.scheduledMaintenance,
  });
  const look = lookFor(state);
  const affected = new Set([
    ...snapshot.components
      .filter((component) => lookFor(component.state) === look)
      .map((component) => component.slug),
    ...snapshot.activeIncidents
      .filter((incident) => incident.state !== "resolved" && lookFor(incident.impact) === look)
      .flatMap((incident) => incident.affectedComponents),
    ...(look === "maintenance"
      ? snapshot.scheduledMaintenance
          .filter((item) => item.state === "active")
          .flatMap((item) => item.affectedComponents)
      : []),
  ]);
  const only = affected.size === 1 ? [...affected][0] : undefined;
  const name = snapshot.components.find((component) => component.slug === only)?.name;
  const describe = sentence[look];
  return {
    look,
    headline: name && describe ? describe(name) : view.statusCopy[copyKey[state]],
  };
}
