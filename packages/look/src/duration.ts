export const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;

export function duration(from: string, to: string) {
  const minutes = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return [
    days && plural(days, "day"),
    hours && plural(hours, "hour"),
    minutes % 60 && plural(minutes % 60, "minute"),
  ]
    .filter(Boolean)
    .join(" ");
}
