import { flicker, INK, type LookName, WAVES, waveAt, waveCharacter } from "@uptime-status/look";
import { MAIL_WORDS } from "./words";

export type MailWord = keyof typeof MAIL_WORDS;

const COLUMNS = 124;
const FROZEN_TIME = 2;
const SPACE = "&nbsp;";
const escaped: Record<string, string> = { "&": "&amp;", " ": SPACE };

function isNearLetter(rows: string[], column: number, row: number) {
  return [row - 1, row, row + 1].some((y) =>
    rows[y]?.slice(Math.max(0, column - 2), column + 3).includes("#"),
  );
}

export function mailArt(word: MailWord, look: LookName, ink: string) {
  const rows = MAIL_WORDS[word];
  const wave = WAVES[look];
  const grid = { columns: COLUMNS, rows: rows.length };
  const lines = rows.map((letters, row) => {
    let line = "";
    let inLetter = false;
    for (let column = 0; column < COLUMNS; column += 1) {
      const isLetter = letters[column] === "#";
      if (isLetter !== inLetter) line += isLetter ? `<b style="color:${ink}">` : "</b>";
      inLetter = isLetter;
      let character = " ";
      if (isLetter) character = INK[Math.floor(flicker(column, row) * INK.length)];
      else if (!isNearLetter(rows, column, row)) {
        const speck = wave.noise > 0 && flicker(column, row * 3) > 0.95 ? 0.2 : 0;
        character = waveCharacter(waveAt(column, row, grid, FROZEN_TIME, wave) + speck);
      }
      line += escaped[character] ?? character;
    }
    return inLetter ? `${line}</b>` : line;
  });
  return lines.join("<br>");
}
