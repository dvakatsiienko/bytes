// puts a 60 px block on top of the open ask's board, which moves its pin: `pushed <px the pin moved>`
(() => {
  const ring = document.querySelector('[data-ring]');
  const doc = ring?.parentElement.querySelector('iframe').contentDocument;
  const pin = doc?.getElementById(ring.getAttribute('data-ring'));
  if (!pin) return 'no-pin';
  const { top } = pin.getBoundingClientRect();
  const block = doc.createElement('div');
  block.style.height = '60px';
  doc.body.prepend(block);

  return `pushed ${ Math.round(pin.getBoundingClientRect().top - top) }`;
})();
