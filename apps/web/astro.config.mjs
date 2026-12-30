import { defineConfig } from "astro/config";

export default defineConfig({
  build: {
    assets: "assets",
    inlineStylesheets: "never",
  },
  compressHTML: true,
  devToolbar: { enabled: false },
  output: "static",
  trailingSlash: "always",
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
