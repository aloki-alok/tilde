import type { SiteConfig, StatusSnapshot } from "@uptime-status/domain";

export type SiteView = {
  locale: string;
  timeZone: string;
  statusCopy: SiteConfig["presentation"]["statusCopy"];
  pollIntervalSeconds: number;
  staleAfterSeconds: number;
  components: Record<string, { icon?: string; checkIntervalSeconds: number }>;
};

export function siteView(site: SiteConfig): SiteView {
  const intervals = new Map(
    site.monitoring.sources.map((source) => [
      source.sourceId,
      source.adapter === "https" ? (source.intervalSeconds ?? 60) : 60,
    ]),
  );
  return {
    locale: site.locale,
    timeZone: site.timeZone,
    statusCopy: site.presentation.statusCopy,
    pollIntervalSeconds: site.monitoring.pollIntervalSeconds,
    staleAfterSeconds: site.monitoring.staleAfterSeconds,
    components: Object.fromEntries(
      site.components.map((component) => [
        component.componentId,
        {
          icon: component.icon,
          checkIntervalSeconds: intervals.get(component.sourceId) ?? 60,
        },
      ]),
    ),
  };
}

export type Component = StatusSnapshot["components"][number];
export type Day = Component["history"][number];
