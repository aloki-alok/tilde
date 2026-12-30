import { describe, expect, test } from "bun:test";
import { WAVES, waveAt } from "../src";

const grid = { columns: 120, rows: 40 };

function peakRows(look: keyof typeof WAVES) {
  const peaks = Array.from({ length: grid.columns }, (_, column) => {
    const densities = Array.from({ length: grid.rows }, (_, row) =>
      waveAt(column, row, grid, 2, WAVES[look]),
    );
    return densities.indexOf(Math.max(...densities));
  });
  return Math.max(...peaks) - Math.min(...peaks);
}

describe("status wave", () => {
  test("an outage is a flat line and a healthy service swings", () => {
    expect(peakRows("outage")).toBe(0);
    expect(peakRows("operational")).toBeGreaterThan(grid.rows / 3);
  });

  test("a degraded service swings less than a healthy one", () => {
    expect(peakRows("degraded")).toBeLessThan(peakRows("operational"));
    expect(peakRows("degraded")).toBeGreaterThan(0);
  });
});
