const KEY = "status-animation";

function storage() {
  try {
    return window.sessionStorage;
  } catch (error) {
    console.warn("This browser blocks storage, so a paused animation plays again next time", error);
    return undefined;
  }
}

export function startMotionControl(hero: { pause(paused: boolean): void }) {
  const button = document.querySelector<HTMLButtonElement>("[data-motion]");
  if (!button) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const saved = storage();
  let paused = saved?.getItem(KEY) === "paused";

  const update = () => {
    button.hidden = still.matches;
    button.textContent = paused ? "Play animation" : "Pause animation";
    hero.pause(paused);
  };
  button.addEventListener("click", () => {
    paused = !paused;
    saved?.setItem(KEY, paused ? "paused" : "playing");
    update();
  });
  still.addEventListener("change", update);
  update();
}
