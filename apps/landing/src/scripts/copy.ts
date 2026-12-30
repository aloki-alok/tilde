const SHOWN_MS = 2000;

export function startCopyButtons(root: ParentNode) {
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    const done = button.querySelector<HTMLElement>("[data-copy-done]");
    if (!navigator.clipboard || !done) continue;
    let reset: ReturnType<typeof setTimeout>;
    button.hidden = false;
    button.addEventListener("click", async () => {
      const copied = await navigator.clipboard.writeText(button.dataset.copy ?? "").then(
        () => true,
        () => false,
      );
      clearTimeout(reset);
      done.textContent = copied ? "Copied" : "Select the text to copy it";
      button.dataset.copied = "";
      reset = setTimeout(() => {
        delete button.dataset.copied;
        done.textContent = "";
      }, SHOWN_MS);
    });
  }
}
