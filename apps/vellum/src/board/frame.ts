import { useEffect, useEffectEvent, useState } from 'react';

import type { Rect } from '@/geometry';

/**
 * A board's frame from the outside: everything vellum does to the document a
 * board runs in, and all it reads there. The frame is of this page's origin.
 */

/** a board stays itself: its links lead nowhere, and its Esc reaches vellum while it is live */
export const useBoardFrame = (
  frame: HTMLIFrameElement | null,
  options: {
    /** where the job's boards are served from; a frame that left it is sent back to `src` */
    home:     string;
    isLive:   boolean;
    onEscape: () => void;
    src:      string;
  },
) => {
  const { home, isLive, src } = options;
  const handleEscape = useEffectEvent(options.onEscape);

  // the comp's own links go nowhere here: the speak logo points at «/», which is vellum
  // itself, and a live board that followed it showed a second loupe inside the canvas
  useEffect(() => {
    if (!frame) return;
    const block = (event: Event) => {
      if (
        isElementOf(frame, event.target) &&
        event.target.closest('a[href], form')
      )
        event.preventDefault();
    };

    return onEveryLoad(frame, (doc) => {
      // a frame that left its board anyway (a script, a redirect) is sent back to it
      if (!doc.location.pathname.startsWith(home)) {
        frame.contentWindow?.location.replace(src);

        return undefined;
      }
      doc.addEventListener('click', block, true);
      doc.addEventListener('submit', block, true);

      return () => {
        doc.removeEventListener('click', block, true);
        doc.removeEventListener('submit', block, true);
      };
    });
  }, [ frame, home, src ]);

  // a live frame has the keyboard, so its own Esc must reach the surface too
  useEffect(() => {
    const view = frame?.contentWindow;
    if (!(isLive && frame && view)) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleEscape();
    };
    view.addEventListener('keydown', handleKey);
    frame.focus();

    return () => view.removeEventListener('keydown', handleKey);
  }, [ frame, isLive ]);
};

/**
 * The box of one element inside its board, in board px, and it follows the
 * element: late fonts, a panel that opens in a live board, a scroll. The frame is
 * 1:1 with the board, so the rect in the frame's own viewport is the place on the
 * board; what is drawn at that box sits over the comp, never inside it.
 */
export const useElementBox = (
  frame: HTMLIFrameElement | null,
  id: string | undefined,
) => {
  const [ box, setBox ] = useState<ElementBox | null>(null);

  // a new revision remounts the frame (keyed by rev), so `frame` changes with it
  useEffect(() => {
    if (!(id && frame)) {
      setBox(null);

      return;
    }

    return onEveryLoad(frame, (doc) =>
      onEveryLayout(doc, () => {
        const next = boxOf(doc.getElementById(id));
        setBox((previous) => (isSameBox(previous, next) ? previous : next));
      }),
    );
  }, [ frame, id ]);

  return box;
};

/** `attach` gets the board's document each time one is loaded, and its return runs before the next */
const onEveryLoad = (
  frame: HTMLIFrameElement,
  attach: (doc: Document) => (() => void) | undefined,
) => {
  let detach: (() => void) | undefined;
  const handleLoad = () => {
    detach?.();
    const doc = frame.contentDocument;
    detach =
      doc && doc.location.href !== 'about:blank' ? attach(doc) : undefined;
  };
  frame.addEventListener('load', handleLoad);
  if (frame.contentDocument?.readyState === 'complete') handleLoad();

  return () => {
    detach?.();
    frame.removeEventListener('load', handleLoad);
  };
};

/** `read` runs now and in the frame after anything that can move an element; an idle board costs nothing */
const onEveryLayout = (doc: Document, read: () => void) => {
  const view = doc.defaultView;
  if (!view) return undefined;
  let raf = 0;
  let movingUntil = performance.now() + SETTLE_MS;
  const step = () => {
    read();
    raf =
      performance.now() < movingUntil || isMoving(doc)
        ? requestAnimationFrame(step)
        : 0;
  };
  // a change starts a transition as often as not, and `step` goes on for as long as one lasts
  const follow = () => {
    movingUntil = Math.max(movingUntil, performance.now() + MOVE_MS);
    if (raf === 0) raf = requestAnimationFrame(step);
  };
  const changes = new MutationObserver(follow);
  changes.observe(doc, {
    attributes:    true,
    characterData: true,
    childList:     true,
    subtree:       true,
  });

  // an image's load never gets as far as the window, a resize starts there
  for (const name of MOVERS) doc.addEventListener(name, follow, LISTEN);
  view.addEventListener('resize', follow);
  doc.fonts.addEventListener('loadingdone', follow);
  step();

  return () => {
    cancelAnimationFrame(raf);
    changes.disconnect();

    for (const name of MOVERS) doc.removeEventListener(name, follow, LISTEN);
    view.removeEventListener('resize', follow);
    doc.fonts.removeEventListener('loadingdone', follow);
  };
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
const isMoving = (doc: Document) =>
  doc
    .getAnimations()
    .some(
      ({ effect, playState, timeline }) =>
        playState === 'running' &&
        timeline === doc.timeline &&
        effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY,
    );

const boxOf = (element: HTMLElement | null): ElementBox | null => {
  if (!element) return null;
  const { height, left, top, width } = element.getBoundingClientRect();

  return {
    h: height,
    radius:
      Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0,
    w: width,
    x: left,
    y: top,
  };
};

const isSameBox = (one: ElementBox | null, other: ElementBox | null) =>
  one === other ||
  (one !== null &&
    other !== null &&
    one.x === other.x &&
    one.y === other.y &&
    one.w === other.w &&
    one.h === other.h &&
    one.radius === other.radius);

/** a node inside the board is of the frame's own realm, never an instance of this page's Element */
const isElementOf = (
  frame: HTMLIFrameElement,
  target: EventTarget | null,
): target is Element => {
  // a window carries its realm's constructors; the dom typings list them on globalThis only
  const view = frame.contentWindow as (Window & typeof globalThis) | null;

  return view !== null && target instanceof view.Element;
};

/** after a load: the runtime's own render and late fonts */
const SETTLE_MS = 1500;
/** after a change: time enough for a transition to start */
const MOVE_MS = 400;

/** an element's box and corner radius, in board px */
interface ElementBox extends Rect {
  radius: number;
}
