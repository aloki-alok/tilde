import { extname } from "node:path";
import type { APIRoute } from "astro";
import { readSiteAsset, site } from "../../lib/build-data";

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

export function getStaticPaths() {
  return Object.entries(assets).map(([asset, path]) => ({ params: { asset }, props: { path } }));
}

export const GET: APIRoute = ({ props }) => {
  const { type, body } = readSiteAsset(props.path as string);
  return new Response(body, {
    headers: {
      "Cache-Control": "public, max-age=3600, must-revalidate",
      "Content-Type": type,
    },
  });
};
