import { expect, test } from "@playwright/test";

const address = `http://127.0.0.1:${Number(process.env.STATUS_E2E_PORT ?? 4321) + 2}/uptime-status/`;

test("the landing page loads clean, fits the screen and links to the source", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get it on GitHub" }).first()).toHaveAttribute(
    "href",
    "https://github.com/aloki-alok/uptime-status",
  );
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  expect(errors).toEqual([]);
});

test("choosing a state repaints the opening", async ({ page }) => {
  await page.goto(address);
  const opening = page.locator("[data-stage]");
  const art = () =>
    opening.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL().length);
  await page.getByRole("button", { name: "Pause animation" }).click();
  const drawn = await art();
  const background = () => opening.evaluate((element) => getComputedStyle(element).backgroundColor);
  const before = await background();
  await page.getByRole("radio", { name: "Outage" }).check();
  await expect(opening).toHaveAttribute("data-look", "outage");
  await expect.poll(background).not.toBe(before);
  await expect.poll(art).not.toBe(drawn);
});

test("search engines and agents get one address and valid data", async ({ page, request }) => {
  await page.goto(address);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://aloki-alok.github.io/uptime-status/",
  );
  const data = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(data ?? "")["@graph"][0].name).toBe("uptime-status");
  const guide = await request.get(`${address}llms.txt`);
  expect(await guide.text()).toContain("## How it compares");
  expect((await request.get(`${address}share.png`)).ok()).toBe(true);
});
