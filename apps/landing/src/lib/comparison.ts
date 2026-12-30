import { REPOSITORY } from "./copy";

export const COMPARED_ON = "30 December 2026";

export const comparison = [
  {
    name: "uptime-status",
    source: REPOSITORY,
    page: "Plain files on any static host",
    email: "Yes",
    license: "AGPL-3.0",
  },
  {
    name: "OpenStatus",
    source: "https://github.com/openstatusHQ/openstatus",
    page: "Their cloud, or your own Docker",
    email: "Yes",
    license: "AGPL-3.0",
  },
  {
    name: "Cachet",
    source: "https://github.com/cachethq/core",
    page: "A Laravel app on your server",
    email: "Yes",
    license: "Its own license",
  },
  {
    name: "Upptime",
    source: "https://github.com/upptime/upptime",
    page: "GitHub Pages",
    email: "Not in its README",
    license: "MIT",
  },
  {
    name: "Uptime Kuma",
    source: "https://github.com/louislam/uptime-kuma",
    page: "An app on your server",
    email: "Not yet",
    license: "MIT",
  },
  {
    name: "cState",
    source: "https://github.com/cstate/cstate",
    page: "Plain files on any static host",
    email: "No",
    license: "MIT",
  },
];
