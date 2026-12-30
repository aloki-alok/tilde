import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { MonitorStore } from "@tilde/monitor";
import { createMonitorApp, publishSeconds } from "../src/app";
import { testSite } from "./fixtures";

function fakeTimers() {
  let nextId = 1;
  const active = new Set<number>();
  return {
    setTimeoutImpl: (_callback: () => void, _ms: number) => {
      const id = nextId++;
      active.add(id);
      return id;
    },
    clearTimeoutImpl: (handle: unknown) => {
      active.delete(handle as number);
    },
    active,
  };
}

describe("createMonitorApp", () => {
  test("shutdown stops the scheduler and clears every timer it started", () => {
    const timers = fakeTimers();
    const store = new MonitorStore(new Database(":memory:"));
    const app = createMonitorApp({
      site: testSite(),
      store,
      sink: { publish: async () => {} },
      setTimeoutImpl: timers.setTimeoutImpl,
      clearTimeoutImpl: timers.clearTimeoutImpl,
    });

    app.start();
    expect(timers.active.size).toBeGreaterThan(0);

    app.stop();
    expect(timers.active.size).toBe(0);
  });

  test("checks every service once on demand, so the first page has real results", async () => {
    const published: string[] = [];
    const app = createMonitorApp({
      site: testSite(),
      store: new MonitorStore(new Database(":memory:")),
      sink: { publish: async (_name, body) => void published.push(body) },
      fetchImpl: (async () => new Response("ok")) as unknown as typeof fetch,
      log: () => {},
    });
    await app.checkAll();
    await app.publish();
    expect(JSON.parse(published[0]).components[0].state).toBe("operational");
  });

  test("a check that cannot be saved is reported with its address name", async () => {
    const logged: Record<string, unknown>[] = [];
    const store = new MonitorStore(new Database(":memory:"));
    store.recordCheck = () => {
      throw new Error("disk is full");
    };
    const app = createMonitorApp({
      site: testSite(),
      store,
      sink: { publish: async () => {} },
      fetchImpl: (async () => new Response("ok")) as unknown as typeof fetch,
      log: (line) => logged.push(line),
      setTimeoutImpl: (callback, ms) => ms === 0 && callback(),
      clearTimeoutImpl: () => {},
    });
    app.start();
    await Bun.sleep(20);
    app.stop();
    expect(logged).toContainEqual({
      kind: "check.failed",
      target: app.targets[0].id,
      message: "disk is full",
    });
  });
});

describe("publishSeconds", () => {
  test("is one minute unless a positive number is set", () => {
    expect(publishSeconds(undefined)).toBe(60);
    expect(publishSeconds("15")).toBe(15);
  });

  test("refuses a value that would publish without a pause", () => {
    for (const value of ["60s", "0", "-5", "", "Infinity", "3000000"])
      expect(() => publishSeconds(value)).toThrow("STATUS_PUBLISH_INTERVAL_SECONDS");
  });
});
