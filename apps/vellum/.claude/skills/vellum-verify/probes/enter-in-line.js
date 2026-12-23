// Enter in the note line, once: agent-browser's own press sends hundreds
(() => {
  const line = document.querySelector('textarea[aria-label^="your note on"]');
  line.dispatchEvent(
    new KeyboardEvent('keydown', {
      bubbles:    true,
      cancelable: true,
      key:        'Enter',
    }),
  );

  return document.activeElement === line;
})();
