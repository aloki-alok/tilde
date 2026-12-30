import {
  flicker,
  INK,
  LOOKS,
  type LookName,
  WAVES,
  type Wave,
  waveAt,
  waveCharacter,
} from "@tilde/look";

const FONT = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const DISPLAY = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const NO_LIGATURES = "0.01px";
const FRAME_MS = 40;
const POINTER_REACH = 150;

class Hero {
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly styles: CSSStyleDeclaration;
  private look: LookName = "operational";
  private wave: Wave = { ...WAVES.operational };
  private width = 0;
  private height = 0;
  private cell = { width: 6, height: 11 };
  private grid = { columns: 1, rows: 1 };
  private letters = new Uint8Array();
  private halo = new Uint8Array();
  private pointer = { x: -1e4, y: -1e4 };
  private time = 2;
  private lastFrame = 0;
  private onScreen = true;
  private paused = false;
  private request = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly context: CanvasRenderingContext2D,
  ) {
    this.styles = getComputedStyle(canvas);
    const area = canvas.parentElement ?? canvas;
    area.addEventListener("pointermove", (event) => {
      const box = canvas.getBoundingClientRect();
      this.pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    });
    area.addEventListener("pointerleave", () => {
      this.pointer = { x: -1e4, y: -1e4 };
    });
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
    }).observe(canvas);
    this.still.addEventListener("change", () => this.play());
    document.fonts.ready.then(() => this.resize());
    this.play();
  }

  pause(paused: boolean) {
    this.paused = paused;
    this.play();
  }

  private isResting() {
    return this.paused || this.still.matches;
  }

  private play() {
    cancelAnimationFrame(this.request);
    if (!this.isResting()) this.request = requestAnimationFrame(this.frame);
  }

  show(next: LookName) {
    this.look = next;
    if (this.isResting()) this.wave = { ...WAVES[next] };
    if (this.width === 0) return;
    this.cutLetters();
    this.draw();
  }

  private cutLetters() {
    const { columns, rows } = this.grid;
    this.letters = new Uint8Array(columns * rows);
    this.halo = new Uint8Array(columns * rows);
    const stencil = document.createElement("canvas");
    stencil.width = columns;
    stencil.height = rows;
    const pen = stencil.getContext("2d", { willReadFrequently: true });
    if (!pen) return;
    const art = LOOKS[this.look].art;
    const lines = this.width >= 760 && art.join(" ").length <= 8 ? [art.join(" ")] : art;
    pen.scale(1 / this.cell.width, 1 / this.cell.height);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `800 100px ${DISPLAY}`;
    const widest = Math.max(...lines.map((line) => pen.measureText(line).width));
    const size = Math.min(
      ((this.width * 0.88) / widest) * 100,
      ((this.height - 90) * 0.86) / lines.length,
    );
    pen.font = `800 ${size}px ${DISPLAY}`;
    lines.forEach((line, index) => {
      const offset = (index - (lines.length - 1) / 2) * size * 0.92;
      pen.fillText(line, this.width / 2, this.height / 2 + 34 + offset);
    });
    const pixels = pen.getImageData(0, 0, columns, rows).data;
    for (let index = 0; index < this.letters.length; index += 1) {
      if (pixels[index * 4 + 3] <= 120) continue;
      this.letters[index] = 1;
      const column = index % columns;
      const row = Math.floor(index / columns);
      for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y += 1)
        for (let x = Math.max(0, column - 2); x <= Math.min(columns - 1, column + 2); x += 1)
          this.halo[y * columns + x] = 1;
    }
  }

  private resize() {
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const size = this.width < 640 ? 7 : 10;
    this.context.font = `500 ${size}px ${FONT}`;
    this.context.letterSpacing = NO_LIGATURES;
    this.cell = { width: this.context.measureText("M").width, height: size * 1.12 };
    this.grid = {
      columns: Math.ceil(this.width / this.cell.width) + 1,
      rows: Math.ceil(this.height / this.cell.height) + 1,
    };
    this.cutLetters();
    this.draw();
  }

  private draw() {
    const { columns, rows } = this.grid;
    const step = Math.floor(this.time * 7);
    const far: string[] = [];
    const near: string[] = [];
    for (let row = 0; row < rows; row += 1) {
      let back = "";
      let front = "";
      const torn = this.wave.noise > 0.5 && flicker(row >> 1, step) > 0.95;
      const slip = torn ? Math.round((flicker(row >> 1, step + 9) - 0.5) * 8) : 0;
      for (let column = 0; column < columns; column += 1) {
        const source = column + slip;
        const index = source >= 0 && source < columns ? row * columns + source : -1;
        if (index >= 0 && this.letters[index]) {
          const lost = this.wave.noise > 0.5 && flicker(column, row + step) > 0.97;
          const turn = Math.floor(this.time * 2 + flicker(row, column) * 4);
          back += " ";
          front += lost ? " " : INK[Math.floor(flicker(column, row + turn) * INK.length)];
          continue;
        }
        front += " ";
        if (index >= 0 && this.halo[index]) {
          back += " ";
          continue;
        }
        let density = waveAt(column, row, this.grid, this.time, this.wave);
        if (this.wave.noise > 0.01 && flicker(column, row * 3 + step) > 0.93)
          density += this.wave.noise * 0.55 * flicker(row, column + step);
        const distance = Math.hypot(
          column * this.cell.width - this.pointer.x,
          row * this.cell.height - this.pointer.y,
        );
        if (distance < POINTER_REACH)
          density +=
            (1 - distance / POINTER_REACH) *
            (0.55 + 0.45 * Math.sin(distance * 0.12 - this.time * 6));
        back += waveCharacter(density);
      }
      far.push(back);
      near.push(front);
    }
    this.context.clearRect(0, 0, this.width, this.height);
    this.context.textBaseline = "top";
    this.context.fillStyle = this.styles.getPropertyValue("--dim");
    far.forEach((line, row) => {
      this.context.fillText(line, 0, row * this.cell.height);
    });
    this.context.fillStyle = this.styles.getPropertyValue("--ink");
    near.forEach((line, row) => {
      this.context.fillText(line, 0, row * this.cell.height);
    });
  }

  private frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    if (!this.onScreen || now - this.lastFrame < FRAME_MS) return;
    const elapsed = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const target = WAVES[this.look];
    const ease = Math.min(1, elapsed * 5);
    for (const key of ["height", "noise", "square", "speed"] as const)
      this.wave[key] += (target[key] - this.wave[key]) * ease;
    this.time += elapsed * this.wave.speed;
    this.draw();
  };
}

export function startHero(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  return context
    ? new Hero(canvas, context)
    : { show(_look: LookName) {}, pause(_paused: boolean) {} };
}
