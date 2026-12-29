// the open ask's tick: its words, on or off, and the hint under it
(() => {
  const button = document.querySelector('aside form button');
  const hint = document.getElementById(button.getAttribute('aria-describedby'));

  return [
    // the key drawn on it is none of its words
    [ ...button.childNodes ]
      .filter(({ nodeName }) => nodeName !== 'KBD')
      .map(({ textContent }) => textContent)
      .join('') + (button.ariaPressed === 'true' ? ' pressed' : ''),
    button.disabled ? 'off' : 'on',
    hint.textContent,
  ].join(', ');
})();
