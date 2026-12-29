/** the page draws the decision first; the cursor stands after the last word */
export const focusLineOf = (decision: string) =>
  requestAnimationFrame(() => {
    const line = document.querySelector<HTMLTextAreaElement>(
      `[data-decision="${ CSS.escape(decision) }"] textarea`,
    );
    line?.focus();
    line?.setSelectionRange(line.value.length, line.value.length);
  });
