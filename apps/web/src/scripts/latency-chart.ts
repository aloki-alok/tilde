import type { ChartPoint } from "../lib/latency";

const VIEWBOX = { width: 600, height: 160 };
const MARGIN = 6;

type DescribeTime = (iso: string) => string;

function finder(card: HTMLElement) {
  return <Found extends Element>(name: string) => {
    const found = card.querySelector<Found>(`[data-${name}]`);
    if (!found) throw new Error(`The response time chart is missing ${name}`);
    return found;
  };
}

function chartTooltip(card: HTMLElement, describeTime: DescribeTime) {
  const find = finder(card);
  const interaction = find<HTMLButtonElement>("latency-interaction");
  const tooltip = find<HTMLElement>("latency-tooltip");
  const tooltipTime = find<HTMLTimeElement>("latency-tooltip-time");
  const tooltipValue = find<HTMLElement>("latency-tooltip-value");
  const tooltipSamples = find<HTMLElement>("latency-tooltip-samples");
  const announcement = find<HTMLElement>("latency-announcement");
  const cursor = find<SVGElement>("chart-cursor");
  const cursorPoint = find<SVGElement>("chart-cursor-point");

  function hide() {
    delete interaction.dataset.selectedAt;
    tooltip.hidden = true;
    cursor.setAttribute("visibility", "hidden");
    cursorPoint.setAttribute("visibility", "hidden");
  }

  function show(point: ChartPoint, announce: boolean) {
    interaction.dataset.selectedAt = point.observedAt;
    tooltipTime.dateTime = point.observedAt;
    tooltipTime.textContent = describeTime(point.observedAt);
    tooltipValue.textContent = `${Math.round(point.avgMs)} ms`;
    tooltipSamples.textContent = `${point.sampleCount} ${point.sampleCount === 1 ? "check" : "checks"}`;
    if (announce)
      announcement.textContent = `${tooltipTime.textContent}, ${tooltipValue.textContent}, ${tooltipSamples.textContent}`;
    cursor.setAttribute("x1", String(point.x));
    cursor.setAttribute("x2", String(point.x));
    cursorPoint.setAttribute("cx", String(point.x));
    cursorPoint.setAttribute("cy", String(point.y));
    cursor.removeAttribute("visibility");
    cursorPoint.removeAttribute("visibility");
    tooltip.hidden = false;
    const box = interaction.getBoundingClientRect();
    const x = (point.x / VIEWBOX.width) * box.width - tooltip.offsetWidth / 2;
    const above = (point.y / VIEWBOX.height) * box.height - tooltip.offsetHeight - 10;
    const left = Math.max(MARGIN, Math.min(box.width - tooltip.offsetWidth - MARGIN, x));
    const top =
      above >= MARGIN ? above : Math.min(box.height - tooltip.offsetHeight - MARGIN, above + 90);
    tooltip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  return { show, hide };
}

function pointForKey(key: string, from: number, last: number) {
  return {
    ArrowLeft: Math.max(0, from - 1),
    ArrowRight: Math.min(last, from + 1),
    Home: 0,
    End: last,
  }[key];
}

function nearestPoint(points: ChartPoint[], area: HTMLElement, clientX: number) {
  const box = area.getBoundingClientRect();
  const x = ((clientX - box.left) / box.width) * VIEWBOX.width;
  const distances = points.map((item) => Math.abs(item.x - x));
  return distances.indexOf(Math.min(...distances));
}

function createChart(card: HTMLElement, describeTime: DescribeTime) {
  const interaction = finder(card)<HTMLButtonElement>("latency-interaction");
  const tooltip = chartTooltip(card, describeTime);
  let points: ChartPoint[] = JSON.parse(interaction.dataset.chartPoints ?? "[]");
  let selected = -1;
  let usesMouse = false;

  function hide() {
    selected = -1;
    tooltip.hide();
  }

  function show(index: number, announce = false) {
    if (!points[index]) return;
    selected = index;
    tooltip.show(points[index], announce);
  }

  function point(event: PointerEvent) {
    if (points.length === 0) return;
    usesMouse = event.pointerType === "mouse";
    show(nearestPoint(points, interaction, event.clientX));
  }

  interaction.addEventListener("pointermove", point);
  interaction.addEventListener("pointerdown", point);
  interaction.addEventListener("pointerleave", () => {
    if (usesMouse) hide();
  });
  interaction.addEventListener("pointercancel", hide);
  interaction.addEventListener("blur", hide);
  interaction.addEventListener("focus", () => {
    if (selected < 0) show(points.length - 1, true);
  });
  interaction.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return hide();
    const last = points.length - 1;
    const next = pointForKey(event.key, selected < 0 ? last : selected, last);
    if (next === undefined) return;
    event.preventDefault();
    usesMouse = false;
    show(next, true);
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Node && !card.contains(event.target)) hide();
  });

  function update(next: ChartPoint[]) {
    const selectedAt = points[selected]?.observedAt;
    points = next;
    interaction.dataset.chartPoints = JSON.stringify(points);
    const kept = points.findIndex((item) => item.observedAt === selectedAt);
    if (kept >= 0) show(kept);
    else if (document.activeElement === interaction && points.length > 0)
      show(points.length - 1, true);
    else hide();
  }

  return { update };
}

export function startLatencyCharts(root: HTMLElement, describeTime: DescribeTime) {
  const charts = new Map<string, ReturnType<typeof createChart>>();
  for (const card of root.querySelectorAll<HTMLElement>("[data-latency-slug]"))
    charts.set(card.dataset.latencySlug ?? "", createChart(card, describeTime));
  return charts;
}
