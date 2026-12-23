/** the page draws the ask first; the cursor stands after the last word */
export const focusLineOf = (ask: string) =>
  requestAnimationFrame(() => {
    const line = document.querySelector<HTMLTextAreaElement>(
      `[data-ask="${ CSS.escape(ask) }"] textarea`,
    );
    line?.focus();
    line?.setSelectionRange(line.value.length, line.value.length);
  });
