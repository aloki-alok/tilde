import { expect, test } from "bun:test";
import { parseKumaServices } from "../src/kuma-history";
import { parseOperatorArgs } from "../src/operator";

test("operator mail requires an explicit flag on a publishing command", () => {
  expect(parseOperatorArgs(["incident", "resolve", "api-outage"])).toMatchObject({
    notifySubscribers: false,
  });
  expect(parseOperatorArgs(["incident", "resolve", "api-outage", "--notify"])).toEqual({
    kind: "incident",
    action: "resolve",
    slug: "api-outage",
    notifySubscribers: true,
  });
  expect(parseOperatorArgs(["maintenance", "schedule", "--notify"])).toMatchObject({
    kind: "maintenance",
    action: "schedule",
    notifySubscribers: true,
  });
  expect(() => parseOperatorArgs(["incident", "list", "--notify"])).toThrow();
  expect(() => parseOperatorArgs(["incident", "open", "--notify", "--notify"])).toThrow();
});

test("a history import maps each service to one Kuma monitor", () => {
  expect(parseKumaServices(["api=11", "website=12"])).toEqual([
    { componentId: "api", monitorId: "11" },
    { componentId: "website", monitorId: "12" },
  ]);
  expect(() => parseKumaServices([])).toThrow("service=monitor");
  expect(() => parseKumaServices(["api"])).toThrow("service=monitor");
  expect(() => parseKumaServices(["api=x"])).toThrow("service=monitor");
  expect(() => parseKumaServices(["api=11", "api=12"])).toThrow("only once");
});
