/** he writes in a line, so nothing that ends only now may take the focus from him, or shut the line */
export const isTyping = () =>
  document.activeElement instanceof HTMLInputElement ||
  document.activeElement instanceof HTMLTextAreaElement;

/** the ref of what has the focus next, for as long as it is asked: once, or it would take it from him later */
export const takeFocus =
  (onTaken: () => void) => (node: HTMLElement | null) => {
    if (!node) return;
    if (!isTyping()) node.focus();
    onTaken();
  };
