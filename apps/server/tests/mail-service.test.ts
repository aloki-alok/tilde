import { afterEach, describe, expect, test } from "bun:test";
import { createMailService } from "../src/mail-service";

const stops: Array<() => void> = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

describe("mail service", () => {
  test("starts again after it stops, and answers 503 in between", async () => {
    let starts = 0;
    const mail = createMailService({
      start: (onExit) => {
        starts += 1;
        if (starts === 1) queueMicrotask(() => onExit(1));
        return { stop: () => {} };
      },
      restartAfterMs: 5,
      port: 1,
      log: () => {},
    });
    stops.push(mail.stop);
    const request = new Request("http://status.test/api/v1/subscriptions", { method: "POST" });
    expect((await mail.forward(request, "203.0.113.7")).status).toBe(503);
    await Bun.sleep(20);
    expect(starts).toBe(2);
  });

  test("passes the request on with the one address that counts", async () => {
    const seen: string[] = [];
    const server = Bun.serve({
      port: 0,
      async fetch(request) {
        seen.push(
          new URL(request.url).pathname,
          request.headers.get("x-forwarded-for") ?? "",
          await request.text(),
        );
        return new Response("accepted", { status: 202 });
      },
    });
    const mail = createMailService({
      start: () => ({ stop: () => {} }),
      restartAfterMs: 5,
      port: server.port ?? 0,
      log: () => {},
    });
    stops.push(mail.stop, () => server.stop(true));
    const response = await mail.forward(
      new Request("http://status.test/api/v1/subscriptions", {
        method: "POST",
        headers: { "x-forwarded-for": "6.6.6.6" },
        body: "email",
      }),
      "203.0.113.7",
    );
    expect(response.status).toBe(202);
    expect(seen).toEqual(["/api/v1/subscriptions", "203.0.113.7", "email"]);
  });
});
