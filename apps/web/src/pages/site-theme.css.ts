import { LOOK_NAMES, pagePalette } from "@uptime-status/look";
import type { APIRoute } from "astro";
import { site } from "../lib/build-data";

export const prerender = true;

export const GET: APIRoute = () => {
  const rules = LOOK_NAMES.map((look) => {
    const palette = pagePalette(site.presentation.semanticColors, look);
    const marks = LOOK_NAMES.map((name) => `--${name}:${palette.marks[name]}`).join(";");
    return `[data-look="${look}"]{--background:${palette.background};--ink:${palette.ink};--soft:${palette.soft};--dim:${palette.dim};--line:${palette.line};${marks}}`;
  });
  return new Response(rules.join("\n"), {
    headers: { "Content-Type": "text/css; charset=utf-8" },
  });
};
