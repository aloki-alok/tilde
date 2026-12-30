import type { Component, SiteView } from "./view";

const MINUTE_MS = 60_000;
const WINDOW_MS = 59 * MINUTE_MS;
type Sample = NonNullable<Component["latency"]>[number];
export type ChartPoint = Sample & { x: number; y: number };

export function chartData(component: Component, view: SiteView) {
  const end = Date.parse(component.latestObservedAt);
  const windowStart = Math.floor(end / MINUTE_MS) * MINUTE_MS - WINDOW_MS;
  const recent = (component.latency ?? []).filter((item) => {
    const observedAt = Date.parse(item.observedAt);
    return observedAt >= windowStart && observedAt <= end;
  });
  if (recent.length === 0) return null;

  const interval = view.components[component.slug]?.checkIntervalSeconds ?? 60;
  const gapMs = Math.max(MINUTE_MS * 1.5, Math.ceil(interval / 60) * MINUTE_MS);
  const values = recent.map((item) => item.avgMs);
  const min = Math.floor(Math.min(...values) / 25) * 25;
  const max = Math.max(Math.ceil(Math.max(...values) / 25) * 25, min + 25);
  const points: ChartPoint[] = recent.map((item) => {
    const elapsed = Math.max(0, Math.min(WINDOW_MS, Date.parse(item.observedAt) - windowStart));
    return {
      ...item,
      x: Number((18 + (elapsed / WINDOW_MS) * 564).toFixed(1)),
      y: Number((142 - ((item.avgMs - min) / (max - min)) * 118).toFixed(1)),
    };
  });
  const segments: ChartPoint[][] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    const joined =
      previous && Date.parse(point.observedAt) - Date.parse(previous.observedAt) <= gapMs;
    if (joined) segments.at(-1)?.push(point);
    else segments.push([point]);
  });
  const checks = recent.reduce((sum, item) => sum + item.sampleCount, 0);
  const average = Math.round(
    recent.reduce((sum, item) => sum + item.avgMs * item.sampleCount, 0) / checks,
  );
  return {
    average,
    checks,
    latest: Math.round(points.at(-1)?.avgMs ?? 0),
    max,
    min,
    points,
    segments,
    windowStart: new Date(windowStart).toISOString(),
  };
}

export type ChartData = NonNullable<ReturnType<typeof chartData>>;

export function chartLines(data: ChartData) {
  return data.segments
    .map(
      (segment) =>
        `<polyline class="chart-average" data-chart-segment points="${segment.map((point) => `${point.x},${point.y}`).join(" ")}"/>`,
    )
    .join("");
}

export function chartSamples(data: ChartData) {
  return data.points
    .map((point) => `<circle class="chart-sample" cx="${point.x}" cy="${point.y}" r="1.7"/>`)
    .join("");
}

export function chartLabel(name: string, data: ChartData) {
  return `${name} response time across ${data.checks} checks in the last 60 minutes. Latest ${data.latest} milliseconds, average ${data.average} milliseconds. Gaps are minutes without a check. Scale ${data.min} to ${data.max} milliseconds.`;
}
