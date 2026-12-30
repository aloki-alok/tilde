import type { Incident, Maintenance, StatusState } from "@uptime-status/domain/schema";

export const LOOK_NAMES = ["operational", "degraded", "outage", "maintenance", "unknown"] as const;
export type LookName = (typeof LOOK_NAMES)[number];

export const LOOKS: Record<LookName, { label: string; mark: string; art: string[] }> = {
  operational: { label: "Operational", mark: "|", art: ["All", "good"] },
  degraded: { label: "Degraded", mark: "+", art: ["Running", "slow"] },
  outage: { label: "Outage", mark: "#", art: ["Service", "outage"] },
  maintenance: { label: "Maintenance", mark: "=", art: ["Planned", "work"] },
  unknown: { label: "No data", mark: ".", art: ["Status", "delayed"] },
};

const lookByState: Record<StatusState, LookName> = {
  operational: "operational",
  degraded: "degraded",
  partial_outage: "outage",
  major_outage: "outage",
  maintenance: "maintenance",
  unknown: "unknown",
};

export function lookFor(state: StatusState) {
  return lookByState[state];
}

export const UPDATE_LABELS: Record<Incident["state"] | Maintenance["state"], string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
  scheduled: "Scheduled",
  active: "In progress",
  verifying: "Checking the result",
  completed: "Completed",
  cancelled: "Cancelled",
};
