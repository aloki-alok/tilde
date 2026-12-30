import { flicker, INK, WAVES, waveAt, waveCharacter } from "@uptime-status/look";
import { escapeHtml } from "../lib/format";
import { required } from "./dom";

const ENVELOPE = [
  ".--------------------.",
  "|\\                  /|",
  "|  \\              /  |",
  "|    \\          /    |",
  "|      `-.  .-'      |",
  "|         `'         |",
  "|                    |",
  "|                    |",
  "'--------------------'",
];
const ROWS = 12;
const SWEEP_MS = 800;
const FRAME_MS = 40;
const BAR = 10;
const MIN_SENDING_MS = 600;

function envelopeFrame(columns: number, elapsed: number) {
  const left = Math.floor((columns - ENVELOPE[0].length) / 2);
  const sweep = (elapsed / SWEEP_MS) * 1.15;
  const lines = Array.from({ length: ROWS }, (_, row) => {
    let line = "";
    for (let column = 0; column < columns; column += 1) {
      const across = column / columns;
      if (across > sweep) line += " ";
      else if (sweep < 1.2 && sweep - across < 0.09)
        line += `<b>${escapeHtml(INK[Math.floor(flicker(column, row + elapsed) * INK.length)])}</b>`;
      else {
        const character = ENVELOPE[row - 1]?.[column - left];
        const beside = ENVELOPE[row - 1] && column >= left - 2 && column < left + 24;
        if (character && character !== " ") line += `<b>${escapeHtml(character)}</b>`;
        else if (beside) line += " ";
        else
          line += waveCharacter(
            waveAt(column, row, { columns, rows: ROWS }, elapsed / 900, WAVES.operational),
          );
      }
    }
    return line;
  });
  return lines.join("\n");
}

function startEnvelope(target: HTMLElement) {
  target.hidden = false;
  const ruler = document.createElement("span");
  ruler.textContent = "0".repeat(20);
  target.replaceChildren(ruler);
  const columns = Math.floor(target.clientWidth / (ruler.getBoundingClientRect().width / 20));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    target.innerHTML = envelopeFrame(columns, SWEEP_MS * 2);
    return () => {};
  }
  const started = performance.now();
  let last = 0;
  let request = requestAnimationFrame(function frame(now) {
    request = requestAnimationFrame(frame);
    if (now - last < FRAME_MS) return;
    last = now;
    target.innerHTML = envelopeFrame(columns, Math.max(0, now - started));
  });
  return () => cancelAnimationFrame(request);
}

async function requestConfirmation(email: string) {
  try {
    const response = await fetch("/api/v1/subscriptions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(15_000),
    });
    return response.status === 202;
  } catch (error) {
    console.warn("Sign-up request failed", error);
    return false;
  }
}

async function showSending<Result>(button: HTMLButtonElement, work: Promise<Result>) {
  let filled = 0;
  const progress = () => {
    button.textContent = `Sending [${"=".repeat(filled)}${"\u00a0".repeat(BAR - filled)}]`;
    filled = Math.min(BAR - 1, filled + 1);
  };
  progress();
  const ticking = setInterval(progress, 80);
  const pause = new Promise((resolve) => setTimeout(resolve, MIN_SENDING_MS));
  const [result] = await Promise.all([work, pause]);
  clearInterval(ticking);
  return result;
}

function closeFromOutside(dialog: HTMLDialogElement) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
}

function emailField(dialog: HTMLDialogElement) {
  const input = required<HTMLInputElement>('input[name="email"]', dialog);
  const problem = required("[data-subscribe-problem]", dialog);
  const clear = () => {
    problem.textContent = "";
    input.removeAttribute("aria-invalid");
  };
  const reject = (message: string) => {
    problem.textContent = message;
    input.setAttribute("aria-invalid", "true");
    input.focus();
  };
  const read = () => {
    const email = input.value.trim();
    if (email && input.validity.valid) return email;
    reject(
      email
        ? "Check the address. It should look like you@company.com."
        : "Enter your email address.",
    );
    return null;
  };
  input.addEventListener("input", clear);
  return { input, clear, reject, read };
}

function signUpSteps(dialog: HTMLDialogElement, field: ReturnType<typeof emailField>) {
  const form = required<HTMLFormElement>("[data-subscribe-form]", dialog);
  const button = required<HTMLButtonElement>("[data-subscribe-send]", dialog);
  const sent = required("[data-subscribe-sent]", dialog);
  const picture = required("[data-subscribe-picture]", dialog);
  const title = required("h2", dialog);
  const idleTitle = title.textContent;
  const idleLabel = button.textContent;
  let stopPicture = () => {};
  let attempt = 0;

  function readyToSend() {
    button.disabled = false;
    button.textContent = idleLabel;
  }

  function ask() {
    attempt += 1;
    stopPicture();
    title.textContent = idleTitle;
    form.hidden = false;
    sent.hidden = true;
    picture.hidden = true;
    field.clear();
    readyToSend();
  }

  function confirm(email: string) {
    title.textContent = "Check your inbox";
    required("[data-subscribe-address]", dialog).textContent = email;
    form.hidden = true;
    sent.hidden = false;
    stopPicture = startEnvelope(picture);
    title.focus();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const email = field.read();
    if (!email) return;
    attempt += 1;
    const mine = attempt;
    button.disabled = true;
    field.clear();
    const accepted = await showSending(button, requestConfirmation(email));
    if (mine !== attempt) return;
    if (accepted) return confirm(email);
    readyToSend();
    field.reject("We could not send that email. Wait a moment, then try again.");
  });
  return { ask };
}

export function startSubscribe() {
  const dialog = document.querySelector<HTMLDialogElement>("[data-subscribe-dialog]");
  if (!dialog) return;
  const field = emailField(dialog);
  const { ask } = signUpSteps(dialog, field);
  for (const trigger of document.querySelectorAll("[data-dialog-open]"))
    trigger.addEventListener("click", () => {
      ask();
      dialog.showModal();
      field.input.focus();
    });
  for (const closer of dialog.querySelectorAll("[data-dialog-close]"))
    closer.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", ask);
  closeFromOutside(dialog);
  dialog.querySelector("[data-subscribe-again]")?.addEventListener("click", () => {
    ask();
    field.input.focus();
    field.input.select();
  });
}
