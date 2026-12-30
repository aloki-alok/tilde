const KEY = "status-animation";

export function startMotionControl(hero: { pause(paused: boolean): void }) {
  const button = document.querySelector<HTMLButtonElement>("[data-motion]");
  if (!button) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = sessionStorage.getItem(KEY) === "paused";

  const update = () => {
    button.hidden = still.matches;
    button.textContent = paused ? "Play animation" : "Pause animation";
    hero.pause(paused);
  };
  button.addEventListener("click", () => {
    paused = !paused;
    sessionStorage.setItem(KEY, paused ? "paused" : "playing");
    update();
  });
  still.addEventListener("change", update);
  update();
}
