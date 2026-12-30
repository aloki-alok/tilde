import { defineConfig } from "astro/config";

export default defineConfig({
  site: process.env.LANDING_SITE ?? "https://aloki-alok.github.io",
  base: process.env.LANDING_BASE ?? "/uptime-status",
  build: { assets: "assets" },
  compressHTML: true,
  devToolbar: { enabled: false },
  trailingSlash: "always",
  vite: {
    ssr: { noExternal: [/^@uptime-status\//] },
  },
});
