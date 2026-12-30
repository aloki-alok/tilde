import { describe, expect, test } from "bun:test";
import second from "../../../examples/second-site.config.json";
import example from "../../../examples/status.config.json";
import { contrast, LOOK_NAMES, pagePalette } from "../src";

const extremes = {
  operational: "#00ff00",
  degraded: "#ffff00",
  outage: "#000080",
  maintenance: "#ffffff",
  unknown: "#000000",
};

describe("page palette", () => {
  for (const [name, colors] of Object.entries({
    example: example.presentation.semanticColors,
    second: second.presentation.semanticColors,
    extremes,
  })) {
    test(`keeps text and marks readable for the ${name} colors`, () => {
      for (const look of LOOK_NAMES) {
        const palette = pagePalette(colors, look);
        expect(contrast(palette.ink, palette.background)).toBeGreaterThanOrEqual(7);
        expect(contrast(palette.soft, palette.background)).toBeGreaterThanOrEqual(4.5);
        for (const mark of LOOK_NAMES) {
          expect(contrast(palette.marks[mark], palette.background)).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  test("gives every state its own background", () => {
    const colors = example.presentation.semanticColors;
    const backgrounds = LOOK_NAMES.map((look) => pagePalette(colors, look).background);
    expect(new Set(backgrounds).size).toBe(LOOK_NAMES.length);
  });

  test("an outage stands out from healthy days on every page", () => {
    for (const look of LOOK_NAMES) {
      const { marks } = pagePalette(example.presentation.semanticColors, look);
      expect(marks.outage).not.toBe(marks.operational);
      expect(marks.degraded).not.toBe(marks.operational);
    }
  });
});
