import type { Database } from "bun:sqlite";
import {
  type Incident,
  type Maintenance,
  type SiteConfig,
  validateIncident,
  validateMaintenance,
} from "@uptime-status/domain";

export type CuratedKind = "incident" | "maintenance";
export type CuratedEvent = Incident | Maintenance;

type StoredRow = { kind: CuratedKind; body: string; revision: number };

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS curated_events(
    kind TEXT NOT NULL CHECK(kind IN ('incident', 'maintenance')),
    slug TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision >= 1),
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY(kind, slug)
  );
  CREATE TABLE IF NOT EXISTS curated_audit(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    slug TEXT NOT NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    before_revision INTEGER,
    after_revision INTEGER NOT NULL,
    published_at TEXT NOT NULL,
    body TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notification_intents(
    site_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('incident', 'maintenance')),
    slug TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision >= 1),
    action TEXT NOT NULL,
    update_id TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(site_id, kind, slug, revision)
  );
`;

function isValid(kind: CuratedKind, event: CuratedEvent, slugs: Set<string>) {
  return kind === "incident"
    ? validateIncident(event, slugs, (event as Incident).state !== "resolved")
    : validateMaintenance(event, slugs);
}

function parseEvent(row: StoredRow): CuratedEvent {
  const event = JSON.parse(row.body) as CuratedEvent;
  if (
    event.revision !== row.revision ||
    !isValid(row.kind, event, new Set(event.affectedComponents))
  )
    throw new Error(`Stored ${row.kind} ${event.slug} is invalid`);
  return event;
}

function withCurrentServices<Event extends CuratedEvent>(events: Event[], slugs: Set<string>) {
  return events
    .map((event) => ({
      ...event,
      affectedComponents: event.affectedComponents.filter((slug) => slugs.has(slug)),
    }))
    .filter((event) => event.affectedComponents.length > 0);
}

export class CuratedStore {
  constructor(
    private readonly db: Database,
    private readonly site: SiteConfig,
  ) {
    db.exec(SCHEMA);
    db.exec("PRAGMA busy_timeout = 5000;");
  }

  get(kind: CuratedKind, slug: string): CuratedEvent | null {
    const row = this.db
      .query("SELECT kind, body, revision FROM curated_events WHERE kind = ? AND slug = ?")
      .get(kind, slug) as StoredRow | null;
    return row ? parseEvent(row) : null;
  }

  all(): { incidents: Incident[]; maintenances: Maintenance[] } {
    const rows = this.db
      .query("SELECT kind, body, revision FROM curated_events ORDER BY updated_at DESC")
      .all() as StoredRow[];
    const events = rows.map((row) => ({ kind: row.kind, event: parseEvent(row) }));
    return {
      incidents: events
        .filter((item) => item.kind === "incident")
        .map((item) => item.event as Incident),
      maintenances: events
        .filter((item) => item.kind === "maintenance")
        .map((item) => item.event as Maintenance),
    };
  }

  published(): { incidents: Incident[]; maintenances: Maintenance[] } {
    const slugs = this.currentServices();
    const { incidents, maintenances } = this.all();
    return {
      incidents: withCurrentServices(incidents, slugs),
      maintenances: withCurrentServices(maintenances, slugs),
    };
  }

  private currentServices() {
    return new Set(this.site.components.map((component) => component.componentId));
  }

  save(
    kind: CuratedKind,
    next: CuratedEvent,
    expectedRevision: number | null,
    actor: string,
    action: string,
    notifySubscribers = false,
  ) {
    const alreadyNamed = this.get(kind, next.slug)?.affectedComponents ?? [];
    if (!isValid(kind, next, new Set([...this.currentServices(), ...alreadyNamed])))
      throw new Error("The public notice is invalid; nothing was published");
    if (next.revision !== (expectedRevision ?? 0) + 1) {
      throw new Error("Revision mismatch; nothing was published");
    }
    const body = JSON.stringify(next);
    const publishedAt = new Date().toISOString();
    const updateId = next.updates.at(-1)?.id ?? "";
    if (notifySubscribers && !updateId) {
      throw new Error("Notification requires a customer update; nothing was published");
    }
    this.db.transaction(() => {
      if (expectedRevision === null) {
        this.db.run(
          "INSERT INTO curated_events(kind, slug, revision, body, updated_at) VALUES (?, ?, ?, ?, ?)",
          [kind, next.slug, next.revision, body, publishedAt],
        );
      } else {
        const changed = this.db.run(
          "UPDATE curated_events SET revision = ?, body = ?, updated_at = ? WHERE kind = ? AND slug = ? AND revision = ?",
          [next.revision, body, publishedAt, kind, next.slug, expectedRevision],
        );
        if (changed.changes !== 1)
          throw new Error("Notice changed since preview; run the command again");
      }
      this.db.run(
        "INSERT INTO curated_audit(kind, slug, action, actor, before_revision, after_revision, published_at, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [kind, next.slug, action, actor, expectedRevision, next.revision, publishedAt, body],
      );
      if (notifySubscribers) {
        this.db.run(
          "INSERT INTO notification_intents(site_id, kind, slug, revision, action, update_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [this.site.siteId, kind, next.slug, next.revision, action, updateId, body, publishedAt],
        );
      }
    })();
  }
}
