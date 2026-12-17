// Shared copy-to-clipboard button behavior for site pages (home, templates,
// convert). Announces state changes in the sibling live region and cleans up
// pending label-reset timers when an AbortSignal fires (e.g. Astro page swaps).

export const wireCopyButton = (
  button: HTMLButtonElement,
  getText: () => string,
  signal?: AbortSignal
) => {
  // Said in a status region too, as a screen reader doesn't read a button's
  // new words when it's the one that changed them.
  const status = button.nextElementSibling;
  const fallbackLabel = button.textContent?.trim() || "Copy";
  const say = (words: string) => {
    button.textContent = words;
    if (status) {
      // Clear first so repeating "Copied" within 2s still fires a live-region mutation.
      status.textContent = "";
      status.textContent = words;
    }
  };
  let timer: number | undefined;
  let press = 0;

  signal?.addEventListener("abort", () => {
    clearTimeout(timer);
  });

  button.addEventListener(
    "click",
    async () => {
      const value = getText();
      if (!value) {
        return;
      }
      const startedLabel = button.dataset.copyLabel ?? fallbackLabel;
      press += 1;
      const current = press;
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(value);
        if (
          current !== press ||
          signal?.aborted ||
          (button.dataset.copyLabel ?? fallbackLabel) !== startedLabel
        ) {
          return;
        }
        say("Copied");
      } catch {
        if (
          current !== press ||
          signal?.aborted ||
          (button.dataset.copyLabel ?? fallbackLabel) !== startedLabel
        ) {
          return;
        }
        // The browser refused, as it does on a page that isn't secure.
        say("Couldn't copy");
      }
      timer = window.setTimeout(() => {
        if (
          current !== press ||
          signal?.aborted ||
          (button.dataset.copyLabel ?? fallbackLabel) !== startedLabel
        ) {
          return;
        }
        button.textContent = startedLabel;
        if (status) {
          status.textContent = "";
        }
      }, 2000);
    },
    signal ? { signal } : undefined
  );
};
