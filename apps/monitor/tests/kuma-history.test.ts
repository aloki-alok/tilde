import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MonitorStore } from "@tilde/monitor";
import { importKumaHistory, undoKumaHistory } from "../src/kuma-history";
import { testSite } from "./fixtures";

const today = Date.parse("2026-09-04T12:00:00Z") / 1000;
const base = testSite();
const site = {
  ...base,
  components: [...base.components, { ...base.components[0], componentId: "website" }],
};
const service = base.components[0].componentId;
let folder: string;
let backup: string;
let store: MonitorStore;

function kumaBackup(path: string) {
  const kuma = new Database(path, { create: true });
  kuma.run("PRAGMA journal_mode = WAL");
  kuma.run("CREATE TABLE monitor (id INTEGER PRIMARY KEY)");
  kuma.run("CREATE TABLE heartbeat (monitor_id INTEGER, important BOOLEAN, status INT, time TEXT)");
  kuma.run(
    "CREATE TABLE stat_daily (monitor_id INT, timestamp INT, ping REAL, up INT, down INT, extras TEXT)",
  );
  kuma.run("INSERT INTO monitor VALUES (11), (12)");
  const days: [string, number, number, string | null][] = [
    ["2026-09-01", 120.125, 100, null],
    ["2026-09-02", 140, 100, null],
    ["2026-09-03", 0, 0, '{"maintenance":2}'],
    ["2026-09-04", 99, 10, null],
  ];
  for (const [date, ping, up, extras] of days) {
    const start = Date.parse(`${date}T00:00:00Z`) / 1000;
    kuma.run("INSERT INTO stat_daily VALUES (11, ?, ?, ?, 0, ?)", [start, ping, up, extras]);
  }
  const changes: [number, string][] = [
    [1, "2026-08-31 23:50:00"],
    [0, "2026-09-01 00:10:00"],
    [1, "2026-09-01 00:20:00"],
    [0, "2026-09-02 00:10:00"],
    [1, "2026-09-02 00:11:00"],
  ];
  for (const change of changes) kuma.run("INSERT INTO heartbeat VALUES (11, 1, ?, ?)", change);
  kuma.run("PRAGMA wal_checkpoint(TRUNCATE)");
  kuma.close();
}

const readDays = () => store.readDays(service, "2026-08-01", "2026-09-30");
const importDays = (monitorId = "11", componentId = service) =>
  importKumaHistory({
    database: store.db,
    site,
    backupPath: backup,
    services: [{ componentId, monitorId }],
    now: today,
  });

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "tilde-kuma-"));
  backup = join(folder, "kuma.sqlite");
  kumaBackup(backup);
  store = new MonitorStore(":memory:");
});

afterEach(() => {
  store.db.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("history from an Uptime Kuma backup", () => {
  test("copies each finished day with its outage length and leaves today out", () => {
    expect(importDays()).toEqual([{ componentId: service, added: 3, kept: 0 }]);
    expect(
      readDays().map((day) => [day.date, day.state, day.uptime, day.down_minutes, day.avg_ms]),
    ).toEqual([
      ["2026-09-01", "major_outage", 99.306, 10, 120.13],
      ["2026-09-02", "degraded", 99.931, 1, 140],
      ["2026-09-03", "maintenance", 100, 0, null],
    ]);
  });

  test("keeps the days the monitor already measured, and can run twice", () => {
    store.recordCheck({
      componentId: service,
      observedAt: Date.parse("2026-09-02T10:00:00Z") / 1000,
      status: 1,
      responseMs: 5,
    });
    store.rollUpDay(service, Date.parse("2026-09-02T00:00:00Z") / 1000);
    expect(importDays()).toEqual([{ componentId: service, added: 2, kept: 1 }]);
    const first = readDays();
    expect(importDays()).toEqual([{ componentId: service, added: 2, kept: 1 }]);
    expect(readDays()).toEqual(first);
    expect(first[1]).toMatchObject({ origin: "native", avg_ms: 5 });
  });

  test("undo removes every imported day, older imports too, and no measured day", () => {
    store.rollUpDay(service, Date.parse("2026-08-20T00:00:00Z") / 1000);
    importDays();
    store.db.run("UPDATE daily SET import_id = 'an-older-import' WHERE date = '2026-09-01'");
    expect(undoKumaHistory(store.db)).toBe(3);
    expect(readDays().map((day) => day.date)).toEqual(["2026-08-20"]);
  });

  test("names the mistake and writes nothing", () => {
    expect(() => importDays("99")).toThrow("Monitor 99 is not in this backup");
    expect(() => importDays("12")).toThrow("Monitor 12 has no finished day in this backup");
    expect(() => importDays("11", "unknown")).toThrow('No service has the id "unknown"');
    const services = [
      { componentId: service, monitorId: "11" },
      { componentId: site.components[1].componentId, monitorId: "99" },
    ];
    expect(() =>
      importKumaHistory({ database: store.db, site, backupPath: backup, services, now: today }),
    ).toThrow("Monitor 99");
    expect(readDays()).toEqual([]);
  });

  test("refuses a file that is not a Kuma backup", () => {
    backup = join(folder, "other.sqlite");
    new Database(backup, { create: true }).run("CREATE TABLE notes (id INTEGER)");
    expect(() => importDays()).toThrow("not an Uptime Kuma 2 backup");
  });
});
