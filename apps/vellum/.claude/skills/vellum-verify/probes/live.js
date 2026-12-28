// the pointer-events of the one live screen's frame, `none` when no screen is live
(() => {
  const live = document.querySelector('.lens-screen-live iframe');

  return live ? getComputedStyle(live).pointerEvents : 'none';
})();
