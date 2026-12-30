const EDGE = 12;

const barAt = (event: Event) =>
  event.target instanceof Element ? event.target.closest<HTMLElement>(".days") : null;

function dayTooltip(tooltip: HTMLElement) {
  let current: HTMLElement | undefined;

  function hide() {
    current?.classList.remove("chosen");
    current = undefined;
    tooltip.hidden = true;
  }

  function show(bar: HTMLElement, index: number) {
    const day = bar.children[Math.max(0, Math.min(bar.children.length - 1, index))];
    if (!(day instanceof HTMLElement)) return;
    hide();
    current = day;
    day.classList.add("chosen");
    const { date = "", text = "" } = day.dataset;
    const title = document.createElement("strong");
    title.textContent = date;
    tooltip.replaceChildren(title, text);
    tooltip.hidden = false;
    bar.setAttribute("aria-valuenow", String([...bar.children].indexOf(day) + 1));
    bar.setAttribute("aria-valuetext", `${date}. ${text}`);
    const box = day.getBoundingClientRect();
    const half = tooltip.offsetWidth / 2 + EDGE;
    const center = Math.min(
      document.documentElement.clientWidth - half,
      Math.max(half, box.left + box.width / 2),
    );
    tooltip.style.left = `${center}px`;
    tooltip.style.top = `${box.top + scrollY - 8}px`;
  }

  function keep() {
    const slug = current?.closest<HTMLElement>("[data-component-slug]")?.dataset.componentSlug;
    const date = current?.dataset.date;
    hide();
    return () => {
      const bar = document.querySelector<HTMLElement>(`[data-component-slug="${slug}"] .days`);
      const day = [...(bar?.querySelectorAll("i") ?? [])].findIndex(
        (item) => item.dataset.date === date,
      );
      if (bar && day >= 0) show(bar, day);
    };
  }

  return { show, hide, keep };
}

export function startDayDetails(root: HTMLElement, tooltip: HTMLElement) {
  const { show, hide, keep } = dayTooltip(tooltip);

  function point(event: PointerEvent) {
    const bar = barAt(event);
    if (!bar) {
      if (event.pointerType === "mouse") hide();
      return;
    }
    const box = bar.getBoundingClientRect();
    show(bar, Math.floor(((event.clientX - box.left) / box.width) * bar.children.length));
  }

  root.addEventListener("pointermove", point);
  document.addEventListener("pointerdown", (event) => {
    if (barAt(event)) point(event);
    else hide();
  });
  root.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") hide();
  });
  root.addEventListener("focusin", (event) => {
    const bar = barAt(event);
    if (bar?.matches(":focus-visible")) show(bar, Number(bar.getAttribute("aria-valuenow")) - 1);
  });
  root.addEventListener("focusout", hide);
  root.addEventListener("keydown", (event) => {
    const bar = barAt(event);
    if (!bar) return;
    if (event.key === "Escape") return hide();
    const index = Number(bar.getAttribute("aria-valuenow")) - 1;
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: bar.children.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    show(bar, next);
  });

  return { keep };
}
