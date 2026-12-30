import { type SiteConfig, validateSiteConfig } from "@uptime-status/domain/site";
import { normalizeEmail } from "@uptime-status/domain/subscription";
import { duration, type LookName, lookFor, pagePalette } from "@uptime-status/look";
import { type MailWord, mailArt } from "./art";

const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

type ConfirmationEvent = {
  kind: "confirmation";
  eventId: string;
  token: string;
  expiresAt: string;
};

export type MailUpdate = { label: string; message: string; publishedAt: string };

type IncidentEvent = {
  kind: "incident" | "resolved";
  eventId: string;
  slug?: string;
  impact?: "degraded" | "partial_outage" | "major_outage";
  startedAt?: string;
  updates?: MailUpdate[];
  title: string;
  message: string;
  publishedAt: string;
  affectedServices?: string[];
};

type MaintenanceEvent = {
  kind: "maintenance";
  eventId: string;
  slug?: string;
  state?: "scheduled" | "active" | "verifying" | "completed" | "cancelled";
  updates?: MailUpdate[];
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  publishedAt: string;
  affectedServices?: string[];
};

export type MailEvent = ConfirmationEvent | IncidentEvent | MaintenanceEvent;

export type MailAttachmentReference = {
  contentId: string;
  path: string;
  alt: string;
};

export type RenderedMail = {
  messageId: string;
  category: MailEvent["kind"];
  from: { name: string; email: string };
  replyTo?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  attachments: MailAttachmentReference[];
};

export type RenderMailInput = {
  site: SiteConfig;
  recipient: string;
  publicBaseUrl: string;
  event: MailEvent;
  unsubscribeToken?: string;
  deliveryId?: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeBaseUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Public mail base URL must be a plain HTTPS origin");
  }
  return url.origin;
}

function nonBlank(value: string, name: string) {
  if (value !== value.trim() || value.length === 0) throw new Error(`${name} must be non-blank`);
  return value;
}

function safeHeaderValue(value: string, name: string) {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code <= 31 || code === 127) throw new Error(`${name} contains unsafe characters`);
  }
  return nonBlank(value, name);
}

function eventIdentifier(value: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) {
    throw new Error("Event ID must contain only safe identifier characters");
  }
  return value;
}

function normalizedAddress(value: string, name: string) {
  const normalized = normalizeEmail(value);
  if (!normalized || normalized !== value)
    throw new Error(`${name} must be a normalized email address`);
  return normalized;
}

function isoTimestamp(value: string, name: string) {
  if (!ISO_TIMESTAMP.test(value) || Number.isNaN(Date.parse(value))) {
    throw new Error(`${name} must be an ISO timestamp`);
  }
  return value;
}

function delivery(site: SiteConfig) {
  if (!site.subscriptions.enabled) throw new Error("Site subscriptions are disabled");
  return site.subscriptions.delivery;
}

function onlyService({ affectedServices }: IncidentEvent) {
  return affectedServices?.length === 1 ? affectedServices[0] : undefined;
}

function eventCopy(event: MailEvent) {
  if (event.kind === "confirmation") {
    return {
      eyebrow: "Confirm subscription",
      title: "Confirm status updates",
      message:
        "Confirm your address and we will email you when something breaks, when it is fixed, and before planned maintenance.",
      action: "Confirm my address",
    };
  }
  if (event.kind === "maintenance") {
    return {
      eyebrow: "Maintenance update",
      title: event.title,
      message: event.message,
      action: "View maintenance",
    };
  }
  if (event.kind === "resolved") {
    return {
      eyebrow: "Incident resolved",
      title: onlyService(event) ? `${onlyService(event)} is operational again` : event.title,
      message: event.message,
      action: "View status",
    };
  }
  return {
    eyebrow: "Incident update",
    title: event.title,
    message: event.message,
    action: "View incident",
  };
}

function eventEmoticon(site: SiteConfig, event: MailEvent) {
  const templates = site.subscriptions.enabled ? site.subscriptions.templates : undefined;
  if (event.kind === "maintenance") return templates?.maintenanceEmoticon ?? "";
  if (event.kind === "resolved") return templates?.resolvedEmoticon ?? "";
  if (event.kind === "incident") return templates?.incidentEmoticon ?? "";
  return "";
}

function eventScene(event: MailEvent): { look: LookName; word: MailWord } {
  if (event.kind === "confirmation") return { look: "operational", word: "Hello" };
  if (event.kind === "resolved") return { look: "operational", word: "Fixed" };
  if (event.kind === "maintenance") {
    if (event.state === "cancelled") return { look: "maintenance", word: "Update" };
    if (event.state === "completed") return { look: "operational", word: "Done" };
    const started = Date.parse(event.publishedAt) >= Date.parse(event.startsAt);
    return { look: "maintenance", word: started ? "Work" : "Soon" };
  }
  if (!event.impact) return { look: "degraded", word: "Update" };
  const look = lookFor(event.impact);
  return { look, word: look === "degraded" ? "Slow" : "Outage" };
}

function siteTime(site: SiteConfig, iso: string) {
  const moment = new Date(isoTimestamp(iso, "Event time"));
  const date = new Intl.DateTimeFormat(site.locale, {
    timeZone: site.timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(moment);
  const time = new Intl.DateTimeFormat(site.locale, {
    timeZone: site.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).format(moment);
  return `${date}, ${time}`;
}

function eventDetails(site: SiteConfig, event: MailEvent) {
  if (event.kind === "confirmation") return [];
  const details: Array<[string, string]> = [];
  if (event.kind === "resolved" && onlyService(event)) details.push(["Incident", event.title]);
  if (event.affectedServices?.length) {
    if (event.affectedServices.length > 20) throw new Error("Too many affected services");
    const names = event.affectedServices.map((name) => {
      if (name.length > 120) throw new Error("Affected service name is too long");
      return safeHeaderValue(name, "Affected service");
    });
    details.push(["Affected services", names.join(", ")]);
  }
  if (event.kind === "maintenance") {
    details.push([
      "Scheduled window",
      `${siteTime(site, event.startsAt)} to ${siteTime(site, event.endsAt)}`,
    ]);
  } else if (event.startedAt) {
    details.push(["Started", siteTime(site, event.startedAt)]);
    if (event.kind === "resolved") {
      details.push(["Lasted", duration(event.startedAt, event.publishedAt)]);
    }
  }
  return details;
}

const FONT = "font-family:'JetBrains Mono',Menlo,Consolas,'Courier New',monospace;";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0"';
const MAX_MAIL_UPDATES = 10;

export function renderStatusMail(input: RenderMailInput): RenderedMail {
  if (!validateSiteConfig(input.site)) throw new Error("Site configuration is invalid");
  const selectedDelivery = delivery(input.site);
  const baseUrl = safeBaseUrl(input.publicBaseUrl);
  const recipient = normalizedAddress(input.recipient, "Recipient");
  const eventId = eventIdentifier(input.event.eventId);
  let deliveryId: string | null = null;
  if (input.event.kind === "confirmation") {
    isoTimestamp(input.event.expiresAt, "Confirmation expiry");
  } else {
    isoTimestamp(input.event.publishedAt, "Published time");
    if (!input.unsubscribeToken) {
      throw new Error("Customer update mail requires an unsubscribe token");
    }
    if (!input.deliveryId) {
      throw new Error("Customer update mail requires a delivery ID");
    }
    deliveryId = eventIdentifier(input.deliveryId);
  }
  if (input.event.kind === "maintenance") {
    const startsAt = isoTimestamp(input.event.startsAt, "Maintenance start");
    const endsAt = isoTimestamp(input.event.endsAt, "Maintenance end");
    if (Date.parse(startsAt) >= Date.parse(endsAt)) {
      throw new Error("Maintenance end must be after its start");
    }
  }
  const templates = input.site.subscriptions.enabled
    ? input.site.subscriptions.templates
    : undefined;
  const copy = eventCopy(input.event);
  const details = eventDetails(input.site, input.event);
  const emoticon = eventEmoticon(input.site, input.event);
  const subjectPrefix = safeHeaderValue(
    templates?.subjectPrefix ?? `${input.site.displayName} status`,
    "Subject prefix",
  );
  const subjectTitle =
    input.event.kind === "resolved" ? `Resolved: ${input.event.title}` : copy.title;
  const subject = safeHeaderValue(`${subjectPrefix}: ${subjectTitle}`, "Subject");
  const actionUrl =
    input.event.kind === "confirmation"
      ? `${baseUrl}/api/v1/subscriptions/confirm?token=${encodeURIComponent(input.event.token)}`
      : input.event.slug
        ? `${baseUrl}/#incident-${encodeURIComponent(input.event.slug)}`
        : baseUrl;
  const unsubscribeUrl = input.unsubscribeToken
    ? `${baseUrl}/api/v1/subscriptions/unsubscribe?token=${encodeURIComponent(input.unsubscribeToken)}`
    : null;
  const attachments: MailAttachmentReference[] = [];
  if (templates?.logoPath) {
    attachments.push({
      contentId: "site-logo",
      path: templates.logoPath,
      alt: input.site.brand.logoAlt,
    });
  }
  if (templates?.headerMedia) {
    attachments.push({
      contentId: "header-media",
      path: templates.headerMedia.path,
      alt: templates.headerMedia.alt,
    });
  }

  const scene = eventScene(input.event);
  const palette = pagePalette(input.site.presentation.semanticColors, scene.look);
  const siteName = escapeHtml(input.site.displayName);
  const logo = attachments.find((attachment) => attachment.contentId === "site-logo");
  const media = attachments.find((attachment) => attachment.contentId === "header-media");
  const brandHtml = logo
    ? `<img src="cid:${logo.contentId}" alt="${escapeHtml(logo.alt)}" width="190" style="display:block;max-width:100%;height:auto;border:0">`
    : siteName;
  const mediaHtml = media
    ? `<tr><td style="padding:20px 24px 0"><img src="cid:${media.contentId}" alt="${escapeHtml(media.alt)}" style="display:block;max-width:100%;height:auto;border:0"></td></tr>`
    : "";
  const updates =
    input.event.kind === "confirmation"
      ? []
      : (input.event.updates ?? []).toReversed().slice(0, MAX_MAIL_UPDATES);
  const earlierText = updates
    .slice(1)
    .map(
      (update) => `${siteTime(input.site, update.publishedAt)}, ${update.label}: ${update.message}`,
    )
    .join("\n");
  const rule = `border-top:1px dashed ${palette.dim};`;
  const updateHtml = updates
    .map(
      (update, index) =>
        `<tr><td width="22" valign="top" style="${FONT}font-size:15px;line-height:22px;color:${index ? palette.soft : palette.ink}">${index ? "o" : "@"}</td><td style="${FONT}font-size:15px;line-height:22px;color:${palette.ink}"><strong>${escapeHtml(update.label)}</strong> <span style="color:${palette.soft};font-size:13px">${siteTime(input.site, update.publishedAt)}</span></td></tr><tr><td valign="top" style="${FONT}font-size:15px;line-height:16px;color:${palette.dim}">${index < updates.length - 1 ? "|<br>|<br>|<br>|" : ""}</td><td valign="top" style="${FONT}padding:2px 0 20px;font-size:15px;line-height:23px;color:${palette.ink}">${escapeHtml(update.message)}</td></tr>`,
    )
    .join("");
  const leadHtml = updates.length
    ? ""
    : `<p style="margin:10px 0 0;font-size:16px;line-height:25px;color:${palette.ink};white-space:pre-line">${escapeHtml(copy.message)}</p>`;
  const detailText = details.map(([label, value]) => `${label}: ${value}`).join("\n");
  const detailHtml = details.length
    ? `<tr><td style="padding:20px 24px 12px"><table ${TABLE}>${details.map(([label, value]) => `<tr><td width="160" valign="top" style="${FONT}${rule}padding:9px 12px 9px 0;font-size:14px;line-height:21px;color:${palette.soft}">${escapeHtml(label)}</td><td style="${FONT}${rule}padding:9px 0;font-size:14px;line-height:21px;color:${palette.ink}">${escapeHtml(value)}</td></tr>`).join("")}</table></td></tr>`
    : "";
  const signOff = templates?.signOff ?? `${input.site.displayName} status`;
  const unsubscribeText = unsubscribeUrl
    ? `\n\nUnsubscribe: ${unsubscribeUrl}`
    : "\n\nYou will not receive updates until you confirm your address.";
  const headers: Record<string, string> = {
    "X-Status-Event": eventId,
  };
  if (unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  return {
    messageId:
      input.event.kind === "confirmation"
        ? `${input.site.siteId}:${eventId}:${input.event.kind}`
        : `${input.site.siteId}:${deliveryId}`,
    category: input.event.kind,
    from: {
      name: safeHeaderValue(selectedDelivery.senderName ?? input.site.displayName, "Sender name"),
      email: normalizedAddress(selectedDelivery.senderEmail, "Sender email"),
    },
    ...(selectedDelivery.replyToEmail
      ? {
          replyTo: normalizedAddress(selectedDelivery.replyToEmail, "Reply-to email"),
        }
      : {}),
    to: recipient,
    subject,
    text: `${emoticon ? `${emoticon} ` : ""}${copy.eyebrow}\n\n${copy.title}\n\n${copy.message}${detailText ? `\n\n${detailText}` : ""}${earlierText ? `\n\nEarlier updates\n${earlierText}` : ""}\n\n${copy.action}: ${actionUrl}\n\n${signOff}${unsubscribeText}`,
    html: `<!doctype html><html lang="${escapeHtml(input.site.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><title>${escapeHtml(copy.title)}</title></head><body style="margin:0;padding:0;background:${palette.background};-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden">${escapeHtml(copy.message)}</div><table ${TABLE} bgcolor="${palette.background}" style="background:${palette.background}"><tr><td align="center"><table ${TABLE} style="max-width:600px;table-layout:fixed;text-align:left"><tr><td style="${FONT}padding:24px 24px 0;font-size:18px;font-weight:700;color:${palette.ink}">${brandHtml}</td></tr><tr><td style="padding:0"><div aria-hidden="true" style="font-family:Menlo,Consolas,'Courier New',monospace;font-size:8px;line-height:9px;height:153px;overflow:hidden;white-space:nowrap;color:${palette.dim}">${mailArt(scene.word, scene.look, palette.ink)}</div></td></tr>${mediaHtml}<tr><td style="${FONT}padding:20px 24px 0;color:${palette.ink}"><p style="margin:0 0 6px;font-size:14px;line-height:21px;color:${palette.soft}">${escapeHtml(emoticon ? `${emoticon} ${copy.eyebrow}` : copy.eyebrow)}</p><h1 style="margin:0;font-size:24px;line-height:31px;font-weight:700;letter-spacing:-.02em">${escapeHtml(copy.title)}</h1>${leadHtml}</td></tr>${detailHtml}${updateHtml ? `<tr><td style="padding:12px 24px 0"><table ${TABLE}>${updateHtml}</table></td></tr>` : ""}<tr><td style="padding:20px 24px 32px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${palette.ink}"><a href="${escapeHtml(actionUrl)}" style="${FONT}display:inline-block;padding:14px 22px;font-size:15px;font-weight:700;color:${palette.background};text-decoration:none">${escapeHtml(copy.action)}</a></td></tr></table></td></tr><tr><td style="padding:0 24px 32px"><div style="${FONT}${rule}padding:16px 0 0;font-size:13px;line-height:20px;color:${palette.soft}"><strong style="color:${palette.ink}">${escapeHtml(signOff)}</strong><br>${unsubscribeUrl ? `You get this because you signed up for ${siteName} status emails. <a href="${escapeHtml(unsubscribeUrl)}" style="color:${palette.soft}">Unsubscribe</a>` : "If you did not ask for this, ignore this email. You will not receive updates until you confirm your address."}</div></td></tr></table></td></tr></table></body></html>`,
    headers,
    attachments,
  };
}
