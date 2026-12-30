// where the open decision's tick is in the window, as `x y`
(() => {
  const box = document
    .querySelector('aside form button')
    .getBoundingClientRect();

  return `${ Math.round(box.x + box.width / 2) } ${ Math.round(box.y + box.height / 2) }`;
})();
