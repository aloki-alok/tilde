import { type Oklch, toHex, toOklch } from "./color";
import { LOOK_NAMES, type LookName } from "./states";

export type SemanticColors = Record<LookName, string>;

export type PagePalette = {
  background: string;
  ink: string;
  soft: string;
  dim: string;
  line: string;
  marks: Record<LookName, string>;
};

const shade = (base: Oklch, l: number, share: number, limit: number) =>
  toHex({ l, c: Math.min(base.c * share, limit), h: base.h });

export function pagePalette(colors: SemanticColors, look: LookName): PagePalette {
  const page = toOklch(colors[look]);
  const soft = shade(page, 0.8, 0.6, 0.085);
  const marks = Object.fromEntries(
    LOOK_NAMES.map((name) => [
      name,
      shade(toOklch(colors[name]), name === "degraded" ? 0.88 : 0.82, 1.1, 0.135),
    ]),
  ) as Record<LookName, string>;
  if (look !== "operational") marks.operational = soft;
  if (look === "outage") marks.outage = "#ffffff";

  return {
    background: shade(page, 0.296, 0.54, 0.1),
    ink: shade(page, 0.96, 0.4, 0.045),
    soft,
    dim: shade(page, 0.53, 0.75, 0.115),
    line: shade(page, 0.41, 0.6, 0.1),
    marks,
  };
}
