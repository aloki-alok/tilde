import { constants, Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteConfig } from "@tilde/domain";
import {
  confirmedDownIntervals,
  ROLLUP_VERSION,
  type RollUpDayResult,
  rollUpDay,
  type UptimeCheckRow,
} from "@tilde/monitor";

type KumaService = { componentId: string; monitorId: string };
type KumaDay = { timestamp: number; ping: number; up: number; down: number; extras: string | null };
type KumaImport = {
  database: Database;
  site: SiteConfig;
  backupPath: string;
  services: KumaService[];
  now: number;
};

const DAY_SECONDS = 86_400;
const READ_ONLY_BY_URI = constants.SQLITE_OPEN_READONLY | constants.SQLITE_OPEN_URI;
const REQUIRED_COLUMNS = {
  heartbeat: ["monitor_id", "important", "status", "time"],
  monitor: ["id"],
  stat_daily: ["monitor_id", "timestamp", "ping", "up", "down", "extras"],
};

export function parseKumaServices(pairs: string[]): KumaService[] {
  const services = pairs.map((pair) => {
    const [, componentId, monitorId] = pair.match(/^([a-z0-9-]+)=([1-9]\d*)$/) ?? [];
    if (!componentId) throw new Error(`Write each pair as service=monitor, not "${pair}"`);
    return { componentId, monitorId };
  });
  if (services.length === 0) throw new Error("Add at least one service=monitor pair");
  if (new Set(services.map((service) => service.componentId)).size !== services.length)
    throw new Error("Name each service only once");
  return services;
}

function openBackup(path: string) {
  if (!existsSync(path)) throw new Error(`There is no file at ${path}`);
  const address = pathToFileURL(resolve(path));
  address.searchParams.set("immutable", "1");
  const kuma = new Database(address.href, READ_ONLY_BY_URI);
  const isKuma = Object.entries(REQUIRED_COLUMNS).every(([table, required]) => {
    const columns = kuma.query<{ name: string }, []>(`PRAGMA table_info(${table})`).all();
    return required.every((name) => columns.some((column) => column.name === name));
  });
  if (!isKuma) {
    kuma.close();
    throw new Error(`${path} is not an Uptime Kuma 2 backup`);
  }
  return kuma;
}

function maintenanceCount(extras: string | null) {
  const count = extras ? Number(JSON.parse(extras)?.maintenance) : 0;
  return count > 0 ? count : 0;
}

function finishedDays(kuma: Database, monitorId: string, cutoff: number): RollUpDayResult[] {
  if (!kuma.query("SELECT id FROM monitor WHERE id = ?").get(monitorId))
    throw new Error(`Monitor ${monitorId} is not in this backup`);
  const days = kuma
    .query<KumaDay, [string, number]>(
      "SELECT timestamp, ping, up, down, extras FROM stat_daily WHERE monitor_id = ? AND timestamp + 86400 <= ? ORDER BY timestamp",
    )
    .all(monitorId, cutoff)
    .filter((day) => day.up > 0 || day.down > 0 || maintenanceCount(day.extras) > 0);
  if (days.length === 0) throw new Error(`Monitor ${monitorId} has no finished day in this backup`);
  const changes = kuma
    .query<UptimeCheckRow, [string, number]>(
      "SELECT CAST(strftime('%s', time) AS INTEGER) AS timestamp, status FROM heartbeat WHERE monitor_id = ? AND important = 1 AND time <= datetime(?, 'unixepoch') ORDER BY time",
    )
    .all(monitorId, cutoff);
  const intervals = confirmedDownIntervals(changes, days[0].timestamp, cutoff);
  return days.map((day) =>
    rollUpDay({
      start: day.timestamp,
      intervals,
      maintenance: maintenanceCount(day.extras),
      up: day.up,
      ping: day.ping,
    }),
  );
}

function saveDay(database: Database, componentId: string, day: RollUpDayResult) {
  return database.run(
    `INSERT INTO daily (component_id, date, state, severity, uptime, down_minutes, avg_ms, rollup_version, origin, import_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'import', 'kuma')
     ON CONFLICT(component_id, date) DO UPDATE SET
       state = excluded.state, severity = excluded.severity, uptime = excluded.uptime,
       down_minutes = excluded.down_minutes, avg_ms = excluded.avg_ms,
       rollup_version = excluded.rollup_version, import_id = excluded.import_id
     WHERE daily.origin = 'import'`,
    [
      componentId,
      day.date,
      day.state,
      day.severity,
      day.uptime,
      day.downMinutes,
      day.avgMs,
      ROLLUP_VERSION,
    ],
  ).changes;
}

export function importKumaHistory({ database, site, backupPath, services, now }: KumaImport) {
  for (const { componentId } of services) {
    if (!site.components.some((component) => component.componentId === componentId))
      throw new Error(`No service has the id "${componentId}" in status.config.json`);
  }
  const cutoff = Math.floor(now / DAY_SECONDS) * DAY_SECONDS;
  const kuma = openBackup(backupPath);
  try {
    const history = services.map(({ componentId, monitorId }) => ({
      componentId,
      days: finishedDays(kuma, monitorId, cutoff),
    }));
    return database.transaction(() =>
      history.map(({ componentId, days }) => {
        const added = days.reduce((total, day) => total + saveDay(database, componentId, day), 0);
        return { componentId, added, kept: days.length - added };
      }),
    )();
  } finally {
    kuma.close();
  }
}

export function undoKumaHistory(database: Database) {
  return database.run("DELETE FROM daily WHERE origin = 'import' AND import_id = 'kuma'").changes;
}
