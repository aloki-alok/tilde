import { describe, expect, test } from "bun:test";
import { createPageBuilds } from "../src/page-builds";

type Notice = { slug: string; state: string };

function snapshot(options: { day?: string; checkedAt?: string; incidents?: Notice[] } = {}) {
  const day = options.day ?? "2026-12-30";
  return JSON.stringify({
    generatedAt: `${day}T${options.checkedAt ?? "09:00:00"}.000Z`,
    activeIncidents: options.incidents ?? [],
    scheduledMaintenance: [],
    recentEvents: [],
  });
}

function builds(build: () => Promise<string>) {
  const failures: unknown[] = [];
  const pages = createPageBuilds({ build, onFailure: (error) => failures.push(error) });
  return { pages, failures };
}

describe("page builds", () => {
  test("builds once and keeps that page while only the checks change", async () => {
    let count = 0;
    const { pages } = builds(async () => `page-${++count}`);
    await pages.update(snapshot());
    await pages.update(snapshot({ checkedAt: "09:01:00" }));
    expect(count).toBe(1);
    expect(pages.current()).toBe("page-1");
  });

  test("builds again for a new incident, an update to it and a new day", async () => {
    let count = 0;
    const { pages } = builds(async () => `page-${++count}`);
    await pages.update(snapshot());
    await pages.update(snapshot({ incidents: [{ slug: "api", state: "investigating" }] }));
    await pages.update(snapshot({ incidents: [{ slug: "api", state: "resolved" }] }));
    await pages.update(
      snapshot({ day: "2026-12-31", incidents: [{ slug: "api", state: "resolved" }] }),
    );
    expect(pages.current()).toBe("page-4");
  });

  test("keeps the last page when a build fails, then tries again", async () => {
    let count = 0;
    const { pages, failures } = builds(async () => {
      count += 1;
      if (count === 2) throw new Error("build failed");
      return `page-${count}`;
    });
    await pages.update(snapshot());
    const next = snapshot({ day: "2026-12-31" });
    await pages.update(next);
    expect(pages.current()).toBe("page-1");
    expect(failures).toHaveLength(1);
    await pages.update(next);
    expect(pages.current()).toBe("page-3");
  });

  test("runs one build at a time and ends on the newest incident", async () => {
    let running = 0;
    let most = 0;
    let count = 0;
    const { pages } = builds(async () => {
      running += 1;
      most = Math.max(most, running);
      await Bun.sleep(5);
      running -= 1;
      return `page-${++count}`;
    });
    await Promise.all([
      pages.update(snapshot()),
      pages.update(snapshot({ incidents: [{ slug: "a", state: "investigating" }] })),
      pages.update(snapshot({ incidents: [{ slug: "b", state: "investigating" }] })),
    ]);
    expect(most).toBe(1);
    expect(pages.current()).toBe("page-3");
  });
});
