import { describe, expect, test } from "bun:test";
import { runWithLimit } from "../src/run-with-limit";

const options = { cwd: process.cwd(), environment: process.env };

describe("run with a time limit", () => {
  test("stops a hung command and the helpers it started", async () => {
    const started = Date.now();
    const exitCode = await runWithLimit(["sh", "-c", "sleep 5 & sleep 5; wait"], {
      ...options,
      limitMs: 100,
    });
    expect(exitCode).not.toBe(0);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test("returns the result of a command that finishes", async () => {
    expect(await runWithLimit(["sh", "-c", "exit 0"], { ...options, limitMs: 2000 })).toBe(0);
    expect(await runWithLimit(["sh", "-c", "exit 3"], { ...options, limitMs: 2000 })).toBe(3);
  });
});
