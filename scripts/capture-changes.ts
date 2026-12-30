import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";

const SITUATIONS = ["operational", "degraded", "outage", "maintenance"];
const FRAME_MS = 110;
const SIZE = { width: 1280, height: 800 };
const FRAMES_EACH = 22;
const WIPE_FRAMES = 4;

async function record(page: Page, address: string, firstFrame: number) {
  await page.clock.install({ time: new Date("2026-09-07T12:00:00Z") });
  await page.goto(address);
  await page.evaluate(() => document.fonts.ready);
  for (let step = 0; step < firstFrame; step += 1) await page.clock.runFor(FRAME_MS);
  const frames: Buffer[] = [];
  for (let step = 0; step < FRAMES_EACH + WIPE_FRAMES; step += 1) {
    await page.clock.runFor(FRAME_MS);
    frames.push(await page.screenshot());
  }
  return frames;
}

async function wipe(from: Buffer, to: Buffer, amount: number) {
  const top = await sharp(to)
    .extract({ left: 0, top: 0, width: SIZE.width, height: Math.round(SIZE.height * amount) })
    .png()
    .toBuffer();
  return sharp(from)
    .composite([{ input: top, left: 0, top: 0 }])
    .png()
    .toBuffer();
}

export async function captureChanges(browser: Browser, base: string, path: string) {
  const recordings = await Promise.all(
    SITUATIONS.map(async (situation, index) => {
      const page = await browser.newPage({ viewport: SIZE, timezoneId: "UTC" });
      return record(page, `${base}/v/${situation}/`, 12 + index * FRAMES_EACH);
    }),
  );
  const frames: Buffer[] = [];
  for (const [index, recording] of recordings.entries()) {
    const next = recordings[(index + 1) % recordings.length];
    frames.push(...recording.slice(WIPE_FRAMES, FRAMES_EACH));
    for (let step = 0; step < WIPE_FRAMES; step += 1)
      frames.push(
        await wipe(recording[FRAMES_EACH + step], next[step], (step + 1) / (WIPE_FRAMES + 1)),
      );
  }
  await sharp(frames, { join: { animated: true } })
    .webp({ quality: 58, effort: 4, loop: 0, delay: frames.map(() => FRAME_MS) })
    .toFile(path);
}
