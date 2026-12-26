// runs before the page's own script: every place the view had, frame by frame, in `window.moves` as [zoom, x, y, opacity]
window.moves = [];
const lookAtView = () => {
  const view = document.querySelector('.react-transform-component');
  if (view) {
    const { a, e, f } = new DOMMatrix(getComputedStyle(view).transform);
    const opacity = Number(getComputedStyle(view.firstElementChild).opacity);
    const now = [ a, e, f, opacity ].map((one) => Math.round(one * 100) / 100);
    if (now.join() !== window.moves.at(-1)?.join()) window.moves.push(now);
  }
  requestAnimationFrame(lookAtView);
};
requestAnimationFrame(lookAtView);
