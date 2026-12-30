import type { APIRoute } from "astro";
import { site } from "../lib/build-data";

export const prerender = true;

export const GET: APIRoute = () => {
  const services = site.components.map(
    (component) => `- ${component.name} (${component.group}): \`${component.componentId}\``,
  );
  const text = `# ${site.displayName} status

> Live status, 90 days of uptime, incidents and planned maintenance for ${site.displayName}.

To answer "is ${site.displayName} working?", read [current.json](/current.json). It needs no key.

- \`latestCheckAt\`: when the services were last checked. If this is more than ${site.monitoring.staleAfterSeconds} seconds old, the current status is unknown.
- \`components[]\`: each service with \`slug\`, \`name\`, \`state\` and \`history\` (one entry per UTC day).
- \`activeIncidents[]\`: open incidents with \`impact\`, \`affectedComponents\` and \`updates\`, oldest update first.
- \`scheduledMaintenance[]\`: planned and running maintenance.
- \`recentEvents[]\`: past incidents and maintenance. Link to one with \`/#incident-<slug>\`.

States: \`operational\`, \`degraded\`, \`partial_outage\`, \`major_outage\`, \`maintenance\`, \`unknown\`.

## Services

${services.join("\n")}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
