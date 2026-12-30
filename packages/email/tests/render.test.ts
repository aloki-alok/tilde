import { describe, expect, test } from "bun:test";
import type { SiteConfig } from "@tilde/domain";
import example from "../../../examples/status.config.json";
import { renderStatusMail } from "../src/render";

const site = {
  ...example,
  subscriptions: {
    enabled: true,
    doubleOptIn: true,
    notificationFanoutEnabled: false,
    delivery: {
      provider: "ses",
      region: "us-east-1",
      senderName: "Example status",
      senderEmail: "status@example.com",
      replyToEmail: "support@example.com",
      contactListName: "status-updates",
      topicName: "incidents",
    },
    templates: {
      logoPath: "./assets/logo-light.png",
      headerMedia: { path: "./assets/wave.gif", alt: "A calm status wave" },
      subjectPrefix: "Example updates",
      incidentEmoticon: ":(",
      maintenanceEmoticon: ":)",
      resolvedEmoticon: "^_^",
      signOff: "The Example team",
    },
    confirmationTtlSeconds: 3600,
    resendCooldownSeconds: 300,
  },
} as SiteConfig;

describe("status mail renderer", () => {
  test("renders deterministic confirmation alternatives without unsubscribe headers", () => {
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      event: {
        kind: "confirmation",
        eventId: "confirm-001",
        token: "secret.token",
        expiresAt: "2026-09-08T11:00:00Z",
      },
    });
    expect(mail.subject).toBe("Example updates: Confirm status updates");
    expect(mail.text).toContain("confirm?token=secret.token");
    expect(mail.html).toContain('src="https://status.example.com/site-assets/mail-logo.png"');
    expect(mail.html).toContain('src="https://status.example.com/site-assets/mail-header.gif"');
    expect(mail.headers["List-Unsubscribe"]).toBeUndefined();
    expect(mail.html).not.toContain("cid:");
  });

  test("keeps the letter art out of the inbox preview", () => {
    const { html } = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      event: {
        kind: "confirmation",
        eventId: "confirm-001",
        token: "secret.token",
        expiresAt: "2026-09-08T11:00:00Z",
      },
    });
    const preview = html.slice(html.indexOf("display:none"), html.indexOf("<table"));
    expect(preview.match(/&zwnj;&nbsp;/g)?.length).toBeGreaterThanOrEqual(100);
  });

  test("adds one-click unsubscribe headers to curated updates", () => {
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com/",
      unsubscribeToken: "unsubscribe-token",
      deliveryId: "delivery-person-001",
      event: {
        kind: "incident",
        eventId: "incident-001",
        title: "API latency",
        message: "Requests are slower than usual.",
        publishedAt: "2026-09-08T10:00:00Z",
        affectedServices: ["Public API"],
      },
    });
    expect(mail.text).toStartWith(":( Incident update");
    expect(mail.headers["List-Unsubscribe"]).toContain("unsubscribe-token");
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.messageId).toBe("example-service:delivery-person-001");
    expect(mail.text).toContain("Affected services: Public API");
    expect(mail.html).toContain("Affected services");
  });

  test("sends when the site writes its own addresses with capitals", () => {
    const { subscriptions } = site;
    if (!subscriptions.enabled) throw new Error("The test site sends email");
    const mail = renderStatusMail({
      site: {
        ...site,
        subscriptions: {
          ...subscriptions,
          delivery: {
            ...subscriptions.delivery,
            senderEmail: "Status@Example.com",
            replyToEmail: "Help@Example.com",
          },
        },
      },
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      event: {
        kind: "confirmation",
        eventId: "confirm-001",
        token: "secret.token",
        expiresAt: "2026-09-08T11:00:00Z",
      },
    });
    expect(mail.from.email).toBe("Status@Example.com");
    expect(mail.replyTo).toBe("Help@Example.com");
  });

  test("names every service when an outage touches all of them", () => {
    const services = Array.from({ length: 200 }, (_, index) => `Service ${index + 1}`);
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      unsubscribeToken: "unsubscribe-token",
      deliveryId: "delivery-all-001",
      event: {
        kind: "incident",
        eventId: "incident-all",
        title: "Everything is failing",
        message: "We are looking for the cause.",
        publishedAt: "2026-09-08T10:00:00Z",
        affectedServices: services,
      },
    });
    expect(mail.text).toContain(`Affected services: ${services.join(", ")}`);
  });

  test("shows scheduled window and services in both maintenance alternatives", () => {
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      unsubscribeToken: "unsubscribe-token",
      deliveryId: "delivery-maintenance-001",
      event: {
        kind: "maintenance",
        eventId: "maintenance-001",
        title: "Voice gateway maintenance",
        message: "New sessions may briefly fail to connect.",
        startsAt: "2026-09-16T12:00:00Z",
        endsAt: "2026-09-16T13:00:00Z",
        publishedAt: "2026-09-15T12:00:00Z",
        affectedServices: ["Live voice gateway", "SIP trunking"],
      },
    });
    expect(mail.text).toContain("Affected services: Live voice gateway, SIP trunking");
    expect(mail.text).toContain("Scheduled window:");
    expect(mail.text).toContain("UTC");
    expect(mail.text).toContain("View maintenance: https://status.example.com");
    expect(mail.html).toContain("Scheduled window");
    expect(mail.html).toContain("Live voice gateway, SIP trunking");
  });

  test("shows the whole incident with the newest update first", () => {
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      unsubscribeToken: "unsubscribe-token",
      deliveryId: "delivery-resolved-002",
      event: {
        kind: "resolved",
        eventId: "resolved-002",
        slug: "api-outage",
        title: "Requests are failing",
        message: "Requests work again.",
        publishedAt: "2026-09-08T11:05:00Z",
        startedAt: "2026-09-08T10:00:00Z",
        impact: "major_outage",
        affectedServices: ["Public API"],
        updates: [
          { label: "Investigating", message: "Looking.", publishedAt: "2026-09-08T10:05:00Z" },
          {
            label: "Resolved",
            message: "Requests work again.",
            publishedAt: "2026-09-08T11:05:00Z",
          },
        ],
      },
    });
    expect(mail.subject).toBe("Example updates: Resolved: Requests are failing");
    expect(mail.text).toContain("Public API is operational again");
    expect(mail.text).toContain("Incident: Requests are failing");
    expect(mail.text).toContain("Lasted: 1 hour 5 minutes");
    expect(mail.text).toContain("Earlier updates\nSep 8, 2026, 10:05 UTC, Investigating: Looking.");
    expect(mail.text).toContain("View status: https://status.example.com/#incident-api-outage");
    expect(mail.html.indexOf("<strong>Resolved")).toBeLessThan(
      mail.html.indexOf("<strong>Investigating"),
    );
    expect(Buffer.byteLength(mail.html)).toBeLessThan(90_000);
  });

  test("uses a recipient-specific provider idempotency key for fanout", () => {
    const render = (recipient: string, deliveryId: string) =>
      renderStatusMail({
        site,
        recipient,
        publicBaseUrl: "https://status.example.com/",
        unsubscribeToken: "unsubscribe-token",
        deliveryId,
        event: {
          kind: "incident",
          eventId: "incident-001",
          title: "API latency",
          message: "Requests are slower than usual.",
          publishedAt: "2026-09-08T10:00:00Z",
        },
      });

    const first = render("first@example.com", "delivery-first");
    const second = render("second@example.com", "delivery-second");
    expect(first.messageId).not.toBe(second.messageId);
    expect(first.headers["X-Status-Event"]).toBe("incident-001");
    expect(second.headers["X-Status-Event"]).toBe("incident-001");
  });

  test("escapes site-controlled copy and refuses unsafe origins", () => {
    const mail = renderStatusMail({
      site,
      recipient: "person@example.com",
      publicBaseUrl: "https://status.example.com",
      unsubscribeToken: "unsubscribe-token",
      deliveryId: "delivery-resolved-001",
      event: {
        kind: "resolved",
        eventId: "resolved-001",
        title: "Resolved <script>alert(1)</script>",
        message: "Everything is stable & monitored.",
        publishedAt: "2026-09-08T10:00:00Z",
      },
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.html).toContain("stable &amp; monitored");
    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "http://status.example.com",
        unsubscribeToken: "unsubscribe-token",
        event: {
          kind: "resolved",
          eventId: "resolved-001",
          title: "Resolved",
          message: "Stable",
          publishedAt: "2026-09-08T10:00:00Z",
        },
      }),
    ).toThrow("plain HTTPS origin");
  });

  test("refuses rendering while site subscriptions are disabled", () => {
    expect(() =>
      renderStatusMail({
        site: example as SiteConfig,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        event: {
          kind: "confirmation",
          eventId: "confirm-001",
          token: "secret",
          expiresAt: "2026-09-08T11:00:00Z",
        },
      }),
    ).toThrow("disabled");
  });

  test("refuses unnormalized or header-injected recipients", () => {
    for (const recipient of [" Person@example.com ", "person@example.com\nBcc: bad@example.com"]) {
      expect(() =>
        renderStatusMail({
          site,
          recipient,
          publicBaseUrl: "https://status.example.com",
          event: {
            kind: "confirmation",
            eventId: "confirm-001",
            token: "secret",
            expiresAt: "2026-09-08T11:00:00Z",
          },
        }),
      ).toThrow("normalized email address");
    }
  });

  test("requires unsubscribe for customer updates and rejects unsafe header values", () => {
    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        event: {
          kind: "incident",
          eventId: "incident-001",
          title: "API latency",
          message: "Requests are slower than usual.",
          publishedAt: "2026-09-08T10:00:00Z",
        },
      }),
    ).toThrow("requires an unsubscribe token");

    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        unsubscribeToken: "unsubscribe-token",
        deliveryId: "delivery-maintenance-001",
        event: {
          kind: "incident",
          eventId: "incident-001\nBcc: bad@example.com",
          title: "API latency",
          message: "Requests are slower than usual.",
          publishedAt: "2026-09-08T10:00:00Z",
        },
      }),
    ).toThrow("safe identifier characters");
  });

  test("rejects ambiguous timestamps and reversed maintenance windows", () => {
    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        unsubscribeToken: "unsubscribe-token",
        event: {
          kind: "resolved",
          eventId: "resolved-001",
          title: "Resolved",
          message: "Stable",
          publishedAt: "2026-09-08T10:00:00",
        },
      }),
    ).toThrow("ISO timestamp");

    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        unsubscribeToken: "unsubscribe-token",
        deliveryId: "delivery-maintenance-001",
        event: {
          kind: "maintenance",
          eventId: "maintenance-001",
          title: "Database maintenance",
          message: "Brief interruptions are possible.",
          startsAt: "2026-09-08T11:00:00Z",
          endsAt: "2026-09-08T10:00:00Z",
          publishedAt: "2026-09-08T09:00:00Z",
        },
      }),
    ).toThrow("after its start");
  });

  test("requires a delivery identity for customer updates", () => {
    expect(() =>
      renderStatusMail({
        site,
        recipient: "person@example.com",
        publicBaseUrl: "https://status.example.com",
        unsubscribeToken: "unsubscribe-token",
        event: {
          kind: "incident",
          eventId: "incident-001",
          title: "API latency",
          message: "Requests are slower than usual.",
          publishedAt: "2026-09-08T10:00:00Z",
        },
      }),
    ).toThrow("requires a delivery ID");
  });
});
