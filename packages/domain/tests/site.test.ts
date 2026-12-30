import { describe, expect, test } from "bun:test";
import emailExample from "../../../examples/email-updates.config.json";
import example from "../../../examples/status.config.json";
import { siteConfigIssues, validateSiteConfig } from "../src/site";

describe("site configuration", () => {
  test("accepts the generic example deployment", () => {
    expect(validateSiteConfig(example)).toBe(true);
  });

  test("allows deployment-owned footer links without unsafe destinations", () => {
    const configured = {
      ...example,
      footer: {
        sections: [
          { heading: "Resources", links: [{ label: "Docs", url: "https://example.com/docs" }] },
        ],
      },
    };
    expect(validateSiteConfig(configured)).toBe(true);
    expect(
      siteConfigIssues({
        ...configured,
        footer: {
          sections: [
            { heading: "Resources", links: [{ label: "Bad", url: "javascript:alert(1)" }] },
          ],
        },
      }),
    ).toContainEqual(expect.objectContaining({ path: "/footer/sections/0/links/0/url" }));
  });

  test("accepts text icons and rejects anything wider or non-ASCII", () => {
    const withIcon = (icon: string) => ({
      ...example,
      components: [{ ...example.components[0], icon }, ...example.components.slice(1)],
    });
    for (const icon of ["{ }", ">_", "#"]) expect(validateSiteConfig(withIcon(icon))).toBe(true);
    for (const icon of ["", " ", "{  }", "wide", "\u{1f600}"]) {
      expect(validateSiteConfig(withIcon(icon))).toBe(false);
    }
  });

  test("rejects unknown keys, duplicate bindings, and unsafe stale policy", () => {
    expect(validateSiteConfig({ ...example, unexpected: true })).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        components: [
          example.components[0],
          { ...example.components[1], sourceId: "sample", monitorRef: "public-api" },
        ],
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          pollIntervalSeconds: 61,
          staleAfterSeconds: 120,
        },
      }),
    ).toBe(false);
  });

  test("reports schema and semantic failures at the owning field", () => {
    expect(siteConfigIssues({ ...example, siteId: "Not valid" })).toContainEqual(
      expect.objectContaining({ kind: "schema", path: "/siteId" }),
    );
    expect(
      siteConfigIssues({
        ...example,
        monitoring: { ...example.monitoring, staleAfterSeconds: 60 },
      }),
    ).toContainEqual({
      kind: "semantic",
      path: "/monitoring/staleAfterSeconds",
      message: "must be at least two polling intervals",
    });
  });

  test("keeps operational and maintenance colors distinct and readable", () => {
    expect(
      validateSiteConfig({
        ...example,
        presentation: {
          ...example.presentation,
          semanticColors: {
            ...example.presentation.semanticColors,
            maintenance: example.presentation.semanticColors.operational,
          },
        },
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        presentation: {
          ...example.presentation,
          semanticColors: {
            ...example.presentation.semanticColors,
            outage: example.presentation.semanticColors.operational,
          },
        },
      }),
    ).toBe(false);
  });

  test("rejects malformed destinations and paths that escape the deployment", () => {
    expect(
      validateSiteConfig({
        ...example,
        domains: { primary: "https://evil.test/path" },
      }),
    ).toBe(false);
    expect(validateSiteConfig({ ...example, displayName: "   " })).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        brand: { ...example.brand, homeUrl: "https:// " },
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        brand: { ...example.brand, logoLightPath: "./../../.env" },
      }),
    ).toBe(false);
  });

  test("does not permit fixture monitoring in production mode", () => {
    expect(validateSiteConfig({ ...example, deploymentMode: "production" })).toBe(false);
  });

  test("accepts a direct HTTPS source in production and rejects unsafe targets", () => {
    const source = {
      sourceId: "website",
      adapter: "https",
      url: "https://example.com/health",
      timeoutMs: 10_000,
    } as const;
    expect(
      validateSiteConfig({
        ...example,
        deploymentMode: "production",
        monitoring: { ...example.monitoring, sources: [source] },
        components: example.components.map((component) => ({
          ...component,
          sourceId: source.sourceId,
        })),
      }),
    ).toBe(true);
    expect(
      validateSiteConfig({
        ...example,
        deploymentMode: "production",
        monitoring: {
          ...example.monitoring,
          sources: [{ ...source, url: "https://user:secret@example.com/health" }],
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: source.sourceId,
        })),
      }),
    ).toBe(false);
  });

  test("requires complete mail configuration before subscriptions can enable", () => {
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: { enabled: true, doubleOptIn: true },
      }),
    ).toBe(false);
  });

  test("accepts subscriptions only with complete valid mail configuration", () => {
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          enabled: true,
          doubleOptIn: true,
          notificationFanoutEnabled: false,
          delivery: {
            provider: "ses",
            region: "us-east-1",
            senderEmail: "status@example.com",
            contactListName: "status-updates",
            topicName: "incidents",
          },
          confirmationTtlSeconds: 86_400,
          resendCooldownSeconds: 900,
        },
      }),
    ).toBe(true);
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          enabled: true,
          disabledReason: "not-ready",
          doubleOptIn: true,
          notificationFanoutEnabled: false,
          delivery: {
            provider: "ses",
            region: "us-east-1",
            senderEmail: "status@example.com",
            contactListName: "status-updates",
            topicName: "incidents",
          },
          confirmationTtlSeconds: 86_400,
          resendCooldownSeconds: 900,
        },
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          enabled: true,
          doubleOptIn: true,
          notificationFanoutEnabled: false,
          delivery: {
            provider: "ses",
            region: "us-east-1",
            senderEmail: "not-an-email",
            contactListName: "status-updates",
            topicName: "incidents",
          },
          confirmationTtlSeconds: 86_400,
          resendCooldownSeconds: 900,
        },
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          enabled: true,
          doubleOptIn: true,
          notificationFanoutEnabled: false,
          delivery: {
            provider: "ses",
            region: "us-east-1",
            senderEmail: "status@example.com",
            contactListName: "status-updates",
            topicName: "incidents",
          },
          confirmationTtlSeconds: 900,
          resendCooldownSeconds: 900,
        },
      }),
    ).toBe(false);
  });

  test("accepts site-owned template options", () => {
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          enabled: true,
          doubleOptIn: true,
          notificationFanoutEnabled: false,
          delivery: {
            provider: "ses",
            region: "us-east-1",
            contactListName: "status-updates",
            topicName: "incidents",
            senderName: "Example Service status",
            senderEmail: "status@example.com",
            replyToEmail: "support@example.com",
          },
          templates: {
            logoPath: "./assets/logo-light.png",
            headerMedia: {
              path: "./assets/status-wave.gif",
              alt: "A calm status indicator",
            },
            subjectPrefix: "Example status",
            incidentEmoticon: ":(",
            maintenanceEmoticon: ":)",
            resolvedEmoticon: "^_^",
            signOff: "The Example Service team",
          },
          confirmationTtlSeconds: 86_400,
          resendCooldownSeconds: 900,
        },
      }),
    ).toBe(true);
  });

  test("rejects inline template markup and unsafe mail asset paths", () => {
    const enabled = {
      enabled: true,
      doubleOptIn: true,
      notificationFanoutEnabled: false,
      delivery: {
        provider: "ses",
        region: "us-east-1",
        contactListName: "status-updates",
        topicName: "incidents",
        senderEmail: "status@example.com",
      },
      confirmationTtlSeconds: 86_400,
      resendCooldownSeconds: 900,
    } as const;

    expect(
      validateSiteConfig({
        ...example,
        subscriptions: { ...enabled, templates: { rawHtml: "<script>bad()</script>" } },
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        subscriptions: {
          ...enabled,
          templates: {
            headerMedia: { path: "./../private.gif", alt: "Private image" },
          },
        },
      }),
    ).toBe(false);
  });

  test("accepts a bare HTTPS source and no retention block (backwards compatible)", () => {
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          sources: [{ sourceId: "sample", adapter: "https", url: "https://example.com/health" }],
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: "sample",
        })),
      }),
    ).toBe(true);
  });

  test("rejects a retention window shorter than the public history display", () => {
    expect(
      siteConfigIssues({
        ...example,
        monitoring: { ...example.monitoring, retention: { dailyDays: 60 } },
      }),
    ).toContainEqual(expect.objectContaining({ path: "/monitoring/retention/dailyDays" }));
  });

  test("rejects malformed accepted-status entries on an HTTPS source", () => {
    const source = {
      sourceId: "website",
      adapter: "https",
      url: "https://example.com/health",
    } as const;
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          sources: [{ ...source, acceptedStatus: ["200-199"] }],
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: source.sourceId,
        })),
      }),
    ).toBe(false);
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          sources: [{ ...source, acceptedStatus: ["999"] }],
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: source.sourceId,
        })),
      }),
    ).toBe(false);
  });

  test("rejects a timeout that outlives its own polling interval", () => {
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          sources: [
            {
              sourceId: "website",
              adapter: "https",
              url: "https://example.com/health",
              intervalSeconds: 60,
              timeoutMs: 90_000,
            },
          ],
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: "website",
        })),
      }),
    ).toBe(false);
  });

  test("rejects a retention key that is no longer configurable", () => {
    expect(
      siteConfigIssues({
        ...example,
        monitoring: {
          ...example.monitoring,
          retention: { dailyDays: 180, checkDays: 7 },
        },
      }),
    ).not.toEqual([]);
  });

  test("accepts a fully populated HTTPS source and retention block", () => {
    expect(
      validateSiteConfig({
        ...example,
        monitoring: {
          ...example.monitoring,
          sources: [
            {
              sourceId: "website",
              adapter: "https",
              url: "https://example.com/health",
              timeoutMs: 5_000,
              intervalSeconds: 30,
              acceptedStatus: ["200-299", "301"],
              confirmRetries: 2,
            },
          ],
          retention: { dailyDays: 180 },
        },
        components: example.components.map((component) => ({
          ...component,
          sourceId: "website",
        })),
      }),
    ).toBe(true);
  });

  test("accepts every image type the page can show", () => {
    for (const type of ["ico", "png", "svg", "webp", "jpg", "jpeg", "gif", "PNG"]) {
      const file = `./assets/logo.${type}`;
      const brand = { ...example.brand, logoLightPath: file, logoDarkPath: file };
      expect(siteConfigIssues({ ...example, brand })).toEqual([]);
    }
  });

  test("names an image that the page or an email cannot show", () => {
    const issues = siteConfigIssues({
      ...example,
      brand: { ...example.brand, faviconPath: "./assets/favicon.tiff" },
      subscriptions: {
        ...emailExample.subscriptions,
        templates: { logoPath: "./assets/logo.svg" },
      },
    });
    expect(issues.map((issue) => issue.path)).toEqual([
      "/brand/faviconPath",
      "/subscriptions/templates/logoPath",
    ]);
  });
});
