import type { SubscriberStatus } from "@tilde/domain/subscription";

export type SubscriberRecord = {
  siteId: string;
  emailKey: string;
  normalizedEmail: string;
  status: SubscriberStatus;
  revision: number;
  tokenVersion: number;
  confirmationTokenHash: string | null;
  confirmationExpiresAt: string | null;
  confirmationSentAt: string | null;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  suppressedAt: string | null;
  suppressionReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ConfirmationOutboxRecord = {
  kind: "subscription-confirmation";
  outboxId: string;
  siteId: string;
  emailKey: string;
  normalizedEmail: string;
  token: string;
  tokenVersion: number;
  createdAt: string;
};

export type SubscriptionCommit = {
  record: SubscriberRecord;
  expectedRevision: number | null;
  outbox?: ConfirmationOutboxRecord;
};

export type SubscriptionCommitResult =
  | { committed: true; record: SubscriberRecord }
  | { committed: false; current: SubscriberRecord | null };
