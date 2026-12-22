// puts a block on top of the open ask's board that grows to 60 px in a second, which moves its pin: `pushed <px the pin moved>`
(() => {
  const ring = document.querySelector('[data-ring]');
  const doc = ring?.parentElement.querySelector('iframe').contentDocument;
  const pin = doc?.getElementById(ring.getAttribute('data-ring'));
  if (!pin) return 'no-pin';
  const { top } = pin.getBoundingClientRect();
  const block = doc.createElement('div');
  block.style.cssText = 'height: 0; transition: height 1s';
  doc.body.prepend(block);
  block.getBoundingClientRect();
  block.style.height = '60px';

  return new Promise((resolve) => {
    setTimeout(
      () =>
        resolve(`pushed ${ Math.round(pin.getBoundingClientRect().top - top) }`),
      1300,
    );
  });
})();
