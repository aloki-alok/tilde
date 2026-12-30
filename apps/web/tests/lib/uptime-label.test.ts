import { expect, test } from "bun:test";
import { uptimeLabel } from "../../src/lib/format";

const history = (knownDays: number) =>
  Array.from({ length: 90 }, (_, index) => {
    const known = index >= 90 - knownDays;
    return {
      date: new Date(Date.UTC(2026, 5, 1 + index)).toISOString().slice(0, 10),
      state: known ? ("operational" as const) : ("unknown" as const),
      severity: "none" as const,
      uptime: known ? 100 : null,
      avgMs: null,
      downMinutes: 0,
    };
  });

test("a new service earns its percentage after a week of data", () => {
  expect(uptimeLabel(history(0))).toBe("No data");
  expect(uptimeLabel(history(1))).toBe("New");
  expect(uptimeLabel(history(6))).toBe("New");
  expect(uptimeLabel(history(7))).toBe("100%");
});
