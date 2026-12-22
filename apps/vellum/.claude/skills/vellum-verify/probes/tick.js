// the open ask's tick: its words, on or off, and the hint under it
(() => {
  const button = document.querySelector('aside form button');
  const hint = document.getElementById(button.getAttribute('aria-describedby'));

  return [
    button.textContent,
    button.disabled ? 'off' : 'on',
    hint.textContent,
  ].join(', ');
})();
