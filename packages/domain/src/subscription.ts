const LOCAL_PART = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const encoder = new TextEncoder();

export function normalizeEmail(input: unknown): string | null {
  if (
    typeof input !== "string" ||
    Array.from(input).some((character) => {
      const code = character.charCodeAt(0);
      return code <= 31 || code === 127;
    })
  ) {
    return null;
  }

  const normalized = input.trim().toLowerCase();
  if (encoder.encode(normalized).byteLength > 254) return null;

  const separator = normalized.lastIndexOf("@");
  if (separator <= 0 || separator !== normalized.indexOf("@")) return null;
  const local = normalized.slice(0, separator);
  const domain = normalized.slice(separator + 1);
  if (
    encoder.encode(local).byteLength > 64 ||
    !LOCAL_PART.test(local) ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..")
  ) {
    return null;
  }

  const labels = domain.split(".");
  if (labels.length < 2 || labels.some((label) => !DOMAIN_LABEL.test(label))) return null;
  return normalized;
}

export type SubscriptionAccepted = { status: "accepted" };
export type SubscriberStatus = "pending" | "active" | "unsubscribed" | "suppressed";
