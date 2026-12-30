import { expect, test } from "bun:test";
import { parseSesSuppression } from "../../src/delivery/feedback";

test("SES bounce and complaint events identify only affected recipients", () => {
  expect(
    parseSesSuppression(
      JSON.stringify({
        eventType: "Bounce",
        mail: { destination: ["other@example.com"] },
        bounce: { bouncedRecipients: [{ emailAddress: " Person@Example.com " }] },
      }),
    ),
  ).toEqual({ reason: "bounce", recipients: ["person@example.com"] });
  expect(
    parseSesSuppression(
      JSON.stringify({
        eventType: "Complaint",
        mail: { destination: ["Person@Example.com"] },
        complaint: { complainedRecipients: [{ emailAddress: "person@example.com" }] },
      }),
    ),
  ).toEqual({ reason: "complaint", recipients: ["person@example.com"] });
  expect(parseSesSuppression(JSON.stringify({ eventType: "Delivery" }))).toBeNull();
  expect(() => parseSesSuppression(JSON.stringify({ eventType: "Bounce" }))).toThrow();
});

test("reads the same event when SNS wraps it", () => {
  const wrap = (message: string) =>
    JSON.stringify({ Type: "Notification", TopicArn: "arn:aws:sns:x", Message: message });
  const bounce = JSON.stringify({
    eventType: "Bounce",
    bounce: { bouncedRecipients: [{ emailAddress: "person@example.com" }] },
  });
  expect(parseSesSuppression(wrap(bounce))).toEqual({
    reason: "bounce",
    recipients: ["person@example.com"],
  });
  expect(
    parseSesSuppression(wrap("Successfully validated SNS topic for Amazon SES event publishing.")),
  ).toBeNull();
});
