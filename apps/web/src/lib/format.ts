import { LOOKS, lookFor, plural } from "@uptime-status/look";
import type { Component, Day } from "./view";

export function escapeHtml(value: string | number) {
  return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

export function formatDate(iso: string, locale: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

export function formatTime(iso: string, locale: string, timeZone: string, zoneName = true) {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
    ...(zoneName ? { timeZoneName: "short" as const } : {}),
  }).format(new Date(iso));
}

export function checkedAgo(latestCheckAt: string, now: number) {
  const minutes = Math.floor((now - Date.parse(latestCheckAt)) / 60_000);
  if (minutes < 1) return "Last checked less than a minute ago.";
  if (minutes < 120) return `Last checked ${plural(minutes, "minute")} ago.`;
  if (minutes < 2880) return `Last checked ${plural(Math.floor(minutes / 60), "hour")} ago.`;
  return `Last checked ${plural(Math.floor(minutes / 1440), "day")} ago.`;
}

export function checkFrequency(seconds: number) {
  if (seconds === 60) return "once a minute";
  return seconds % 60 === 0 ? `every ${seconds / 60} minutes` : `every ${seconds} seconds`;
}

const DAYS_BEFORE_A_PERCENTAGE = 7;

export function uptimeLabel(history: Component["history"]) {
  const known = history.filter((day) => day.state !== "unknown").length;
  if (known > 0 && known < DAYS_BEFORE_A_PERCENTAGE) return "New";
  const measured = history.flatMap((day) => (day.uptime === null ? [] : [day.uptime]));
  if (measured.length === 0) return "No data";
  const average = measured.reduce((sum, uptime) => sum + uptime, 0) / measured.length;
  return average >= 100 ? "100%" : `${Math.min(99.999, average).toFixed(3)}%`;
}

export function dayDetails(day: Day, locale: string) {
  const date = `${formatDate(`${day.date}T00:00:00Z`, locale, "UTC")} (UTC)`;
  const { label } = LOOKS[lookFor(day.state)];
  if (day.state === "unknown") return { date, text: "No data" };
  const uptime = day.uptime === null ? "" : `, ${Number(day.uptime.toFixed(3))}% uptime`;
  const minutes = Math.round(day.downMinutes);
  const lasted =
    day.state === "operational" || day.state === "maintenance" || day.downMinutes === 0
      ? ""
      : minutes < 1
        ? " for under a minute"
        : ` for about ${plural(minutes, "minute")}`;
  return { date, text: `${label}${lasted}${uptime}` };
}
