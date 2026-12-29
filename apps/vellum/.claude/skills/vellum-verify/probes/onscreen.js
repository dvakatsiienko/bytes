// the screen of the focused element, whole on the surface or cut: `whole <screen>` / `cut <screen> …`
(() => {
  const screen = document.activeElement?.closest('[data-screen]');
  if (!screen) return 'no focused screen';
  const s = document
    .querySelector('.react-transform-wrapper')
    .getBoundingClientRect();
  const b = screen.getBoundingClientRect();
  const isWhole =
    b.left >= s.left &&
    b.right <= s.right &&
    b.top >= s.top &&
    b.bottom <= s.bottom;
  const name = screen.getAttribute('data-screen');

  return isWhole
    ? `whole ${ name }`
    : `cut ${ name } ${ [ b.left, b.right, s.right ].map(Math.round).join(' ') }`;
})();
