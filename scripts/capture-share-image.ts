import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const [address, output = "apps/landing/public/share.png"] = process.argv.slice(2);
if (!address) throw new Error("Usage: bun scripts/capture-share-image.ts <landing page address>");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(address);
  await page.addStyleTag({
    content:
      ".site-header nav, .actions, .states { display: none !important } .opening { height: 630px } .opening .hero { height: 390px } .pitch h1 { max-width: none; font-size: 44px }",
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: resolve(output) });
} finally {
  await browser.close();
}
