import { Database } from "bun:sqlite";
import type { ConfirmationOutboxRecord, SubscriberRecord } from "../src/subscriptions/repository";
import { SqliteSubscriptionRepository } from "../src/subscriptions/sqlite-repository";

export class TestSubscriptionStore extends SqliteSubscriptionRepository {
  private readonly database: Database;

  constructor() {
    const database = new Database(":memory:");
    super(database);
    this.database = database;
  }

  get records() {
    const rows = this.database.query("SELECT email_key, body FROM subscribers").all() as {
      email_key: string;
      body: string;
    }[];
    return new Map(rows.map((row) => [row.email_key, JSON.parse(row.body) as SubscriberRecord]));
  }

  get confirmationOutbox() {
    return this.database
      .query(
        `SELECT site_id AS siteId, email_key AS emailKey, normalized_email AS normalizedEmail,
           token, token_version AS tokenVersion, created_at AS createdAt
         FROM confirmation_outbox ORDER BY token_version`,
      )
      .all() as ConfirmationOutboxRecord[];
  }
}
