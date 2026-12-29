// the open decision's tick: its words, on or off
(() => {
  const button = document.querySelector('aside form button');

  return [
    // the key drawn on it is none of its words
    [ ...button.childNodes ]
      .filter(({ nodeName }) => nodeName !== 'KBD')
      .map(({ textContent }) => textContent)
      .join('') + (button.ariaPressed === 'true' ? ' pressed' : ''),
    button.disabled ? 'off' : 'on',
  ].join(', ');
})();
