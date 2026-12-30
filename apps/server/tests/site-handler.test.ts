import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSiteHandler } from "../src/site-handler";

const folders: string[] = [];

function site(options: { forwardApi?: (request: Request) => Promise<Response> } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "status-handler-"));
  folders.push(folder);
  const pageDirectory = join(folder, "page");
  mkdirSync(join(pageDirectory, "history"), { recursive: true });
  mkdirSync(join(pageDirectory, "assets"));
  writeFileSync(join(pageDirectory, "index.html"), "home page");
  writeFileSync(join(pageDirectory, "history/index.html"), "history page");
  writeFileSync(join(pageDirectory, "current.json"), "old");
  writeFileSync(join(pageDirectory, "assets/page.css"), "body{}");
  writeFileSync(join(folder, "current.json"), "live");
  writeFileSync(join(folder, "monitor.db"), "private");
  const handle = createSiteHandler({
    pageDirectory: () => pageDirectory,
    snapshotPath: join(folder, "current.json"),
    ...options,
  });
  return (path: string, init?: RequestInit) =>
    handle(new Request(`http://status.test${path}`, init));
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("site handler", () => {
  test("serves a page for each folder and sends a missing slash to it", async () => {
    const get = site();
    expect(await (await get("/")).text()).toBe("home page");
    expect(await (await get("/history/")).text()).toBe("history page");
    const redirect = await get("/history");
    expect(redirect.status).toBe(308);
    expect(redirect.headers.get("location")).toBe("/history/");
  });

  test("serves the live status instead of the copy from the build", async () => {
    const response = await site()("/current.json");
    expect(await response.text()).toBe("live");
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });

  test("keeps built assets for a year and pages for no time", async () => {
    const get = site();
    expect((await get("/assets/page.css")).headers.get("cache-control")).toContain("immutable");
    expect((await get("/")).headers.get("cache-control")).toBe("no-cache");
  });

  test("never leaves the page folder", async () => {
    const get = site();
    for (const path of ["/%2e%2e/monitor.db", "/..%2fmonitor.db", "/assets/..%2f..%2fmonitor.db"]) {
      expect((await get(path)).status).toBe(404);
    }
    for (const path of ["/%E0%A4%A", "/%00", `/${"a".repeat(5000)}`]) {
      expect((await get(path)).status).toBe(404);
    }
  });

  test("never redirects to another site", async () => {
    const response = await site()("//history");
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("/history/");
  });

  test("blocks inline code and framing on every answer", async () => {
    for (const path of ["/", "/missing"]) {
      const headers = (await site()(path)).headers;
      expect(headers.get("content-security-policy")).toContain("default-src 'none'");
      expect(headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  test("answers only reads outside the email routes", async () => {
    expect((await site()("/", { method: "POST" })).status).toBe(405);
  });

  test("sends email routes to the mail service, and only when email is on", async () => {
    expect((await site()("/api/v1/subscriptions", { method: "POST" })).status).toBe(404);
    const get = site({ forwardApi: async () => new Response("accepted", { status: 202 }) });
    expect((await get("/api/v1/subscriptions", { method: "POST" })).status).toBe(202);
  });
});
