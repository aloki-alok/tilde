import type { LookName } from "@tilde/look";
import { startDayDetails } from "@tilde/web/scripts/day-details.ts";
import { required } from "@tilde/web/scripts/dom.ts";
import { startHero } from "@tilde/web/scripts/hero.ts";
import { startMotionControl } from "@tilde/web/scripts/motion-control.ts";
import { startCopyButtons } from "./copy";

startCopyButtons(document);

const heroes = [...document.querySelectorAll<HTMLCanvasElement>("[data-hero]")].map((canvas) => {
  const hero = startHero(canvas);
  hero.show(canvas.dataset.hero as LookName);
  return hero;
});

startMotionControl({
  pause: (paused) => {
    for (const hero of heroes) hero.pause(paused);
  },
});

const stage = required("[data-stage]");
const states = required("[data-states]");
states.hidden = false;
states.addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  const look = event.target.value as LookName;
  stage.dataset.look = look;
  heroes[0].show(look);
});

const tooltip = required("#day-details");
for (const days of document.querySelectorAll<HTMLElement>("[data-days]"))
  startDayDetails(days, tooltip);
