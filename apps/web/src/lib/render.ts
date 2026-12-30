import type { Incident, Maintenance, StatusSnapshot } from "@uptime-status/domain";
import {
  duration,
  LOOK_NAMES,
  LOOKS,
  type LookName,
  lookFor,
  UPDATE_LABELS,
} from "@uptime-status/look";
import { dayDetails, escapeHtml, formatDate, formatTime, uptimeLabel } from "./format";
import type { Component, SiteView } from "./view";

type Update = { state: keyof typeof UPDATE_LABELS; message: string; publishedAt: string };

const mark = (look: LookName) =>
  `<span class="mark-${look}" aria-hidden="true">${LOOKS[look].mark}</span>`;

const names = (slugs: string[], components: Component[]) =>
  slugs.map((slug) => components.find((component) => component.slug === slug)?.name ?? slug);

function moment(iso: string, view: SiteView) {
  const date = formatDate(iso, view.locale, view.timeZone);
  const time = formatTime(iso, view.locale, view.timeZone);
  return `<time datetime="${escapeHtml(iso)}">${date}, ${time}</time><small data-your-time="${escapeHtml(iso)}" hidden></small>`;
}

function timeline(updates: Update[], look: LookName, view: SiteView) {
  const items = updates
    .toReversed()
    .map(
      (update) =>
        `<li><div><strong>${UPDATE_LABELS[update.state]}</strong>${moment(update.publishedAt, view)}</div><p>${escapeHtml(update.message)}</p></li>`,
    );
  return `<ol class="timeline line-${look}">${items.join("")}</ol>`;
}

type Notice = {
  slug: string;
  look: LookName;
  label: string;
  title: string;
  lead: string;
  updates: Update[];
};

function notice({ slug, look, label, title, lead, updates }: Notice, view: SiteView) {
  return `<section class="notice line-${look}" id="incident-${escapeHtml(slug)}"><p class="notice-state mark-${look}"><span aria-hidden="true">${LOOKS[look].mark}</span> ${label}</p><h2>${escapeHtml(title)}</h2><p class="lead">${lead}</p>${timeline(updates, look, view)}</section>`;
}

export function renderNotices(snapshot: StatusSnapshot, view: SiteView) {
  const affects = (slugs: string[]) =>
    `Affects ${escapeHtml(names(slugs, snapshot.components).join(", "))}.`;
  const incidents = snapshot.activeIncidents
    .filter((incident) => incident.state !== "resolved")
    .map((incident) => {
      const look = lookFor(incident.impact);
      return notice(
        {
          ...incident,
          look,
          label: LOOKS[look].label,
          lead: `Started ${moment(incident.startedAt, view)} ${affects(incident.affectedComponents)}`,
        },
        view,
      );
    });
  const maintenance = snapshot.scheduledMaintenance
    .filter((item) => ["scheduled", "active", "verifying"].includes(item.state))
    .map((item) =>
      notice(
        {
          ...item,
          look: "maintenance",
          label: item.state === "scheduled" ? "Planned maintenance" : "Under maintenance",
          lead: `${moment(item.startsAt, view)} to ${moment(item.endsAt, view)} ${affects(item.affectedComponents)} ${escapeHtml(item.expectedImpact)}`,
        },
        view,
      ),
    );
  return [...incidents, ...maintenance].join("");
}

function serviceRow(component: Component, view: SiteView, isCurrent: boolean) {
  const look = isCurrent ? lookFor(component.state) : "unknown";
  const days = component.history
    .map((day) => {
      const { date, text } = dayDetails(day, view.locale);
      const dayLook = lookFor(day.state);
      return `<i class="mark-${dayLook}" data-date="${escapeHtml(date)}" data-text="${escapeHtml(text)}">${LOOKS[dayLook].mark}</i>`;
    })
    .join("");
  const latest = component.history.at(-1);
  const { date, text } = latest ? dayDetails(latest, view.locale) : { date: "", text: "No data" };
  const label = look === "maintenance" ? "Under maintenance" : LOOKS[look].label;
  return `<div class="service" data-component-slug="${escapeHtml(component.slug)}"><span class="icon" aria-hidden="true">${escapeHtml(view.components[component.slug]?.icon ?? "")}</span><h3>${escapeHtml(component.name)}</h3><div class="days" tabindex="0" role="slider" aria-label="${escapeHtml(component.name)}, daily history" aria-valuemin="1" aria-valuemax="${component.history.length}" aria-valuenow="${component.history.length}" aria-valuetext="${escapeHtml(`${date}. ${text}`)}">${days}</div><span class="uptime" data-uptime>${uptimeLabel(component.history)}</span><span class="state mark-${look}" data-state>${label}</span></div>`;
}

export function renderServices(snapshot: StatusSnapshot, view: SiteView, isCurrent: boolean) {
  const groups = Map.groupBy(snapshot.components, (component) => component.group);
  const seen = new Set(
    snapshot.components.flatMap((component) => component.history.map((day) => lookFor(day.state))),
  );
  const plain = snapshot.components.every((component) => !view.components[component.slug]?.icon);
  const sections = [...groups].map(
    ([group, components]) =>
      `<section class="group${plain ? " no-icons" : ""}"><div class="heading"><h2>${escapeHtml(group)}</h2><p>Uptime over the last 90 days</p></div>${components.map((component) => serviceRow(component, view, isCurrent)).join("")}<div class="axis" aria-hidden="true"><div><span>90 days ago</span><span>Today</span></div></div></section>`,
  );
  const legend = LOOK_NAMES.filter((look) => look !== "unknown" || seen.has(look)).map(
    (look) => `<span>${mark(look)}${LOOKS[look].label}</span>`,
  );
  return `${sections.join("")}<p class="legend">${legend.join("")}</p>`;
}

type PastEvent = Incident | Maintenance;
const isIncident = (event: PastEvent): event is Incident => "startedAt" in event;
const startOf = (event: PastEvent) => (isIncident(event) ? event.startedAt : event.startsAt);

function pastEvent(event: PastEvent, snapshot: StatusSnapshot, view: SiteView) {
  const incident = isIncident(event);
  const look = incident ? lookFor(event.impact) : "maintenance";
  const start = startOf(event);
  const end = incident ? event.resolvedAt : event.endsAt;
  const length = !end
    ? "end time not recorded"
    : `${incident ? "lasted" : "planned for"} ${duration(start, end)}`;
  const facts = [
    [incident ? "Started" : "Planned start", moment(start, view)],
    [incident ? "Ended" : "Planned end", end ? moment(end, view) : "Not recorded"],
    ["Type", `<span class="mark-${look}">${LOOKS[look].label}</span>`],
    ["Affected", escapeHtml(names(event.affectedComponents, snapshot.components).join(", "))],
  ].map(([term, detail]) => `<div><dt>${term}</dt><dd>${detail}</dd></div>`);
  return `<details class="incident" id="incident-${escapeHtml(event.slug)}"><summary>${mark(look)}<strong>${escapeHtml(event.title)}</strong><span>${UPDATE_LABELS[event.state]}</span><em>${formatDate(start, view.locale, view.timeZone)}, ${length}</em></summary><div class="incident-body"><dl>${facts.join("")}</dl>${timeline(event.updates, look, view)}</div></details>`;
}

export function renderPast(snapshot: StatusSnapshot, view: SiteView) {
  const events = snapshot.recentEvents.toSorted(
    (first, second) => Date.parse(startOf(second)) - Date.parse(startOf(first)),
  );
  const list = events.length
    ? events.map((event) => pastEvent(event, snapshot, view)).join("")
    : `<p class="empty">No incidents or maintenance have been published.</p>`;
  return `<div class="heading"><h2>Past incidents</h2><p>Times in ${escapeHtml(view.timeZone)}</p></div>${list}`;
}
