import type { LookName } from "./states";

export const RAMP = " .:-=+*";
export const INK = "#%@&8$";

export type Wave = {
  height: number;
  noise: number;
  square: number;
  speed: number;
};

export const WAVES: Record<LookName, Wave> = {
  operational: { height: 1, noise: 0, square: 0, speed: 1 },
  degraded: { height: 0.45, noise: 0.35, square: 0, speed: 0.6 },
  outage: { height: 0, noise: 1, square: 0, speed: 1 },
  maintenance: { height: 0.62, noise: 0, square: 1, speed: 0.45 },
  unknown: { height: 0.2, noise: 0, square: 0, speed: 0.3 },
};

export function flicker(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5;
  return value - Math.floor(value);
}

export type Grid = { columns: number; rows: number };

export function waveAt(column: number, row: number, grid: Grid, time: number, wave: Wave) {
  const { height, square } = wave;
  const smooth = 1 - square;
  const across = column / grid.columns;
  const swell =
    0.35 +
    0.65 * Math.abs(Math.sin(across * 5.2 + time * 0.35) * Math.cos(across * 2.1 - time * 0.2));
  const envelope = swell + (0.75 - swell) * square;
  let density = 0;
  for (let line = 0; line < 3; line += 1) {
    let swing = Math.sin(
      across * (9 + line * 5 * smooth + square * 4) +
        time * (1.1 + line * 0.35 * smooth) +
        line * 1.9 * smooth,
    );
    swing += (Math.max(-1, Math.min(1, swing * 7)) - swing) * square;
    const center =
      grid.rows * 0.54 + height * grid.rows * 0.36 * envelope * swing * (1 - square * line * 0.28);
    const distance = (row - center) / (1.6 + line * 1.5 * smooth);
    density += Math.exp(-distance * distance) * (1 - line * 0.18);
  }
  return density + height * smooth * 0.22 * Math.max(0, Math.sin(across * 18 - time + row * 0.22));
}

export function waveCharacter(density: number) {
  return RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor(density * 6.5)))];
}
