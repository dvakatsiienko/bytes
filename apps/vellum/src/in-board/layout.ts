/** `read` runs now and in the frame after anything that can move an element; an idle board costs nothing. Returns the way to have it run again */
export const onEveryLayout = (read: () => void) => {
  let raf = 0;
  let movingUntil = performance.now() + SETTLE_MS;
  const step = () => {
    read();
    raf =
      performance.now() < movingUntil || isMoving()
        ? requestAnimationFrame(step)
        : 0;
  };
  // a change starts a transition as often as not, and `step` goes on for as long as one lasts
  const follow = () => {
    movingUntil = Math.max(movingUntil, performance.now() + MOVE_MS);
    if (raf === 0) raf = requestAnimationFrame(step);
  };
  const changes = new MutationObserver(follow);
  changes.observe(document, EVERY_CHANGE);

  // an image's load never gets as far as the window, a resize starts there
  for (const name of MOVERS) document.addEventListener(name, follow, LISTEN);
  addEventListener('resize', follow);
  document.fonts.addEventListener('loadingdone', follow);
  step();

  return follow;
};
export const EVERY_CHANGE = {
  attributes:    true,
  characterData: true,
  childList:     true,
  subtree:       true,
};
const MOVERS = [
  'animationstart',
  'load',
  'pointerover',
  'scroll',
  'transitionrun',
] as const;
const LISTEN = { capture: true, passive: true };

/** something is on its way and will arrive; a spinner that turns for ever is not, nor what a scroll moves */
const isMoving = () =>
  document
    .getAnimations()
    .some(
      ({ effect, playState, timeline }) =>
        playState === 'running' &&
        timeline === document.timeline &&
        effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY,
    );

/** after a load: the runtime's own render and late fonts */
export const SETTLE_MS = 1500;
/** after a change: time enough for a transition to start */
const MOVE_MS = 400;
