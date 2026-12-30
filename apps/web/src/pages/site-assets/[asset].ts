import { readFileSync } from "node:fs";
import { extname } from "node:path";
import type { APIRoute } from "astro";
import { site, siteAssetPath } from "../../lib/build-data";

export const prerender = true;

const brandAssets = {
  "logo-light": site.brand.logoLightPath,
  "logo-dark": site.brand.logoDarkPath,
  "icon-light": site.brand.iconLightPath,
  "icon-dark": site.brand.iconDarkPath,
  favicon: site.brand.faviconPath,
};
const assets: Record<string, string> = {};
for (const [name, path] of Object.entries(brandAssets)) {
  if (path) assets[`${name}${extname(path)}`] = path;
}
if (site.subscriptions.enabled && site.subscriptions.templates?.logoPath) {
  assets[`mail-logo${extname(site.subscriptions.templates.logoPath)}`] =
    site.subscriptions.templates.logoPath;
}
if (site.subscriptions.enabled && site.subscriptions.templates?.headerMedia) {
  assets[`mail-header${extname(site.subscriptions.templates.headerMedia.path)}`] =
    site.subscriptions.templates.headerMedia.path;
}

const contentTypes: Record<string, string> = {
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

export function getStaticPaths() {
  return Object.entries(assets).map(([asset, path]) => ({ params: { asset }, props: { path } }));
}

export const GET: APIRoute = ({ props }) => {
  const path = siteAssetPath(props.path as string);
  const contentType = contentTypes[extname(path).toLowerCase()];
  if (!contentType) throw new Error(`Unsupported site asset type: ${extname(path)}`);

  return new Response(readFileSync(path), {
    headers: {
      "Cache-Control": "public, max-age=3600, must-revalidate",
      "Content-Type": contentType,
    },
  });
};
