import type { SiteConfig } from "@tilde/domain";
import type { SchedulerTarget } from "@tilde/monitor";

export type MonitorTarget = SchedulerTarget & {
  url: string;
  timeoutMs?: number;
  acceptedStatus?: string[];
  confirmRetries?: number;
  componentIds: string[];
};

export function buildMonitorTargets(site: SiteConfig): MonitorTarget[] {
  return site.monitoring.sources
    .filter((source) => source.adapter === "https")
    .map((source) => ({
      id: source.sourceId,
      url: source.url,
      timeoutMs: source.timeoutMs,
      acceptedStatus: source.acceptedStatus,
      confirmRetries: source.confirmRetries,
      intervalSeconds: source.intervalSeconds ?? 60,
      componentIds: site.components
        .filter((component) => component.sourceId === source.sourceId)
        .map((component) => component.componentId),
    }));
}
