import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const words = ["Hello", "Outage", "Slow", "Fixed", "Soon", "Work", "Done", "Update"];
const browser = await chromium.launch();
const page = await browser.newPage();
const masks = await page.evaluate((list) => {
  const columns = 124;
  const rows = 17;
  const cell = { width: 4.8, height: 9 };
  const font = (size: number) => `800 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  return list.map((word) => {
    const canvas = document.createElement("canvas");
    canvas.width = columns;
    canvas.height = rows;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas is unavailable");
    pen.scale(1 / cell.width, 1 / cell.height);
    pen.textBaseline = "middle";
    pen.font = font(100);
    pen.font = font(Math.min(112, (282 / pen.measureText(word).width) * 100));
    pen.fillText(word, 22, 80);
    const { data } = pen.getImageData(0, 0, columns, rows);
    return Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, column) =>
        data[(row * columns + column) * 4 + 3] > 110 ? "#" : " ",
      )
        .join("")
        .trimEnd(),
    );
  });
}, words);
await browser.close();

const entries = words.map(
  (word, index) => `  ${word}: [\n${masks[index].map((row) => `    "${row}",`).join("\n")}\n  ],`,
);
await Bun.write(
  resolve(import.meta.dir, "../packages/email/src/words.ts"),
  `export const MAIL_WORDS = {\n${entries.join("\n")}\n};\n`,
);
