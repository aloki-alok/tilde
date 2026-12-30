import type { StatusSnapshot } from "@tilde/domain";
import type { LookName } from "@tilde/look";
import { formatDate, formatTime } from "@tilde/look";
import { checkedAgo } from "../lib/format";
import { chartData, chartLabel, chartLines, chartSamples } from "../lib/latency";
import { isLiveSnapshot } from "../lib/live-snapshot";
import { renderNotices, renderPast, renderServices } from "../lib/render";
import { currentStatus, isCurrent } from "../lib/status";
import type { SiteView } from "../lib/view";
import { startDayDetails } from "./day-details";
import { required } from "./dom";
import { startHero } from "./hero";
import { startLatencyCharts } from "./latency-chart";
import { startMotionControl } from "./motion-control";
import { startSubscribe } from "./subscribe";

const REQUEST_TIMEOUT_MS = 8_000;
const CLOCK_MS = 15_000;

const readJson = (selector: string) => JSON.parse(required(selector).textContent ?? "null");

const root = required("[data-status-root]");
const view: SiteView = readJson("[data-site-view]");
let snapshot: StatusSnapshot = readJson("[data-snapshot]");
const previewTime = root.dataset.previewTime;
let clockOffset = previewTime ? Date.parse(previewTime) - Date.now() : 0;
const live = root.dataset.live === "true";
const hero = startHero(required<HTMLCanvasElement>("[data-hero]"));
const dayDetails = startDayDetails(root, required("#day-details"));
const latencyCharts = startLatencyCharts(
  root,
  (iso) =>
    `${formatDate(iso, view.locale, view.timeZone)}, ${formatTime(iso, view.locale, view.timeZone)}`,
);
startSubscribe();
startMotionControl(hero);

function showYourTime() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const element of root.querySelectorAll<HTMLElement>("[data-your-time]")) {
    const iso = element.dataset.yourTime ?? "";
    const local = formatTime(iso, view.locale, zone, false);
    if (local === formatTime(iso, view.locale, view.timeZone, false)) continue;
    element.textContent = `${local} your time`;
    element.hidden = false;
  }
}

const rendered = new Map([
  ["[data-notices]", renderNotices(snapshot, view)],
  ["[data-past]", renderPast(snapshot, view)],
]);

function replaceSection(selector: string, html: string) {
  const section = required(selector);
  if (rendered.get(selector) === html) return;
  rendered.set(selector, html);
  const open = [...section.querySelectorAll("details[open]")].map((item) => item.id);
  const focused = section.contains(document.activeElement)
    ? document.activeElement?.closest<HTMLElement>("[data-component-slug], details")
    : undefined;
  const showDayAgain = dayDetails.keep();
  section.innerHTML = html;
  for (const id of open) document.getElementById(id)?.setAttribute("open", "");
  if (focused?.id) document.getElementById(focused.id)?.querySelector("summary")?.focus();
  else if (focused?.dataset.componentSlug)
    section
      .querySelector<HTMLElement>(`[data-component-slug="${focused.dataset.componentSlug}"] .days`)
      ?.focus();
  showDayAgain();
}

function showStatus() {
  const now = Date.now() + clockOffset;
  const { look, headline } = currentStatus(snapshot, view, now);
  replaceSection("[data-services]", renderServices(snapshot, view, isCurrent(snapshot, view, now)));
  const title = required("[data-headline]");
  if (title.textContent !== headline) title.textContent = headline;
  required("[data-checked]").textContent = checkedAgo(snapshot.latestCheckAt, now);
  if (document.documentElement.dataset.look !== look) {
    document.documentElement.dataset.look = look;
    hero.show(look);
  }
}

function updateLatency() {
  for (const component of snapshot.components) {
    const card = root.querySelector<HTMLElement>(`[data-latency-slug="${component.slug}"]`);
    if (!card) continue;
    const data = chartData(component, view);
    card.hidden = data === null;
    latencyCharts.get(component.slug)?.update(data?.points ?? []);
    if (!data) continue;
    const set = (name: string, value: string) => {
      const target = card.querySelector(`[data-${name}]`);
      if (target) target.textContent = value;
    };
    set("latency-now", `${data.latest} ms`);
    set("latency-average", `${data.average} ms`);
    set("latency-count", String(data.checks));
    set("chart-max", `${data.max} ms`);
    set("chart-min", `${data.min} ms`);
    set("chart-start", formatTime(data.windowStart, view.locale, view.timeZone));
    const lines = card.querySelector("[data-chart-segments]");
    const samples = card.querySelector("[data-chart-samples]");
    if (lines) lines.innerHTML = chartLines(data);
    if (samples) samples.innerHTML = chartSamples(data);
    card.querySelector("svg")?.setAttribute("aria-label", chartLabel(component.name, data));
  }
}

function apply(next: StatusSnapshot) {
  if (Date.parse(next.generatedAt) < Date.parse(snapshot.generatedAt)) return;
  const notices = renderNotices(next, view);
  const past = renderPast(next, view);
  renderServices(next, view, true);
  snapshot = next;
  replaceSection("[data-notices]", notices);
  replaceSection("[data-past]", past);
  updateLatency();
  showYourTime();
  root.dataset.sourceRevision = snapshot.sourceRevision;
}

let refreshing: Promise<void> | undefined;

async function load() {
  try {
    const response = await fetch("/current.json", {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return;
    const next: unknown = await response.json();
    if (!isLiveSnapshot(next, Object.keys(view.components))) return;
    const served = Date.parse(response.headers.get("Date") ?? "");
    const age = Number(response.headers.get("Age") ?? 0) || 0;
    if (Number.isFinite(served)) clockOffset = served + age * 1000 - Date.now();
    apply(next);
  } finally {
    showStatus();
    openLinked();
  }
}

function refresh() {
  refreshing ??= load()
    .catch((error: unknown) => console.warn("Status refresh failed", error))
    .finally(() => {
      refreshing = undefined;
    });
}

let openedLink = "";

function openLinked() {
  const id = location.hash.slice(1);
  if (id === openedLink) return;
  const target = id.startsWith("incident-") ? document.getElementById(id) : null;
  if (!target) return;
  openedLink = id;
  if (target instanceof HTMLDetailsElement) target.open = true;
  target.scrollIntoView({ block: "start" });
}

root.addEventListener("click", (event) => {
  const summary = event.target instanceof Element ? event.target.closest("summary") : null;
  const incident = summary?.parentElement;
  if (!(incident instanceof HTMLDetailsElement)) return;
  openedLink = incident.open ? "" : incident.id;
  history.replaceState(null, "", incident.open ? location.pathname : `#${incident.id}`);
});
addEventListener("hashchange", openLinked);

hero.show(document.documentElement.dataset.look as LookName);
if (!live) showStatus();
showYourTime();
openLinked();
if (live) {
  refresh();
  setInterval(refresh, view.pollIntervalSeconds * 1000);
  setInterval(() => {
    if (!refreshing) showStatus();
  }, CLOCK_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
}
