// Enter on a focused decision link must follow the link, never answer the open decision: focuses the ask-2 row
// and sends one Enter keydown from it; the caller reads the design after
(() => {
  const link = document.querySelector('a[href$="/decision/2"]');
  link.focus();
  link.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
  );

  return document.activeElement === link
    ? 'sent from the ask-2 link'
    : 'focus missed';
})();
