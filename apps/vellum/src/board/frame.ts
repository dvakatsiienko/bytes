import { useEffect, useEffectEvent, useState } from 'react';

import type { Address, Part } from '../../wire/index.ts';
import { addressOf, resolve } from '../../wire/index.ts';
import { drawnParts, pointedAt } from '@/board/drawn.ts';
import type { Rect } from '@/geometry';
import { letterOf } from '@/nav';
import { guardDrops } from '@/pictures';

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
      // over a live board a file never passes the page itself
      const unguard = guardDrops(doc);

      return () => {
        unguard();
        doc.removeEventListener('click', block, true);
        doc.removeEventListener('submit', block, true);
      };
    });
  }, [ frame, home, src ]);

  // a live frame has the keyboard, so Esc and vellum's own keys must get out of it too
  useEffect(() => {
    const view = frame?.contentWindow;
    if (!(isLive && frame && view)) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleEscape();
      else passKey(frame, event);
    };
    view.addEventListener('keydown', handleKey);
    frame.focus();

    return () => view.removeEventListener('keydown', handleKey);
  }, [ frame, isLive ]);
};

/** a key of vellum's own goes on to the page, unless the board took it or somebody types there */
const passKey = (frame: HTMLIFrameElement, event: KeyboardEvent) => {
  const { altKey, code, ctrlKey, key, metaKey, repeat, shiftKey } = event;
  const isEnter = key === 'Enter';
  if (
    event.defaultPrevented ||
    altKey ||
    ((metaKey || ctrlKey) && !isEnter) ||
    !(isEnter || OWN_KEY.test(letterOf(event))) ||
    (isElementOf(frame, event.target) &&
      event.target.closest(isEnter ? `${ TYPED_IN }, ${ PRESSED }` : TYPED_IN))
  )
    return;
  const passed = new KeyboardEvent('keydown', {
    cancelable: true,
    code,
    ctrlKey,
    key,
    metaKey,
    repeat,
    shiftKey,
  });
  if (!window.dispatchEvent(passed)) event.preventDefault();
};
const OWN_KEY = /^[cjkpr\d?]$/u;
const TYPED_IN =
  'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]';
/** what answers Enter by itself */
const PRESSED = 'a[href], button, summary, [role=button], [tabindex]';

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
  const [ box, setBox ] = useState<(ElementBox & { id: string }) | null>(null);

  // a new revision remounts the frame (keyed by rev), so `frame` changes with it
  useEffect(() => {
    if (!(id && frame)) {
      setBox(null);

      return;
    }

    return onEveryLoad(frame, (doc) =>
      onEveryLayout(doc, () => {
        const next = boxOf(doc.getElementById(id));
        setBox((previous) =>
          isSameBox(previous, next) && previous?.id === (next ? id : undefined)
            ? previous
            : next && { ...next, id },
        );
      }),
    );
  }, [ frame, id ]);

  return box;
};

/**
 * The boxes of commented elements, in board px, and the comments whose element is
 * not in the drawn board. The board is read again when its elements changed; the
 * boxes follow every layout. Nothing is called gone before the runtime has drawn.
 */
export const useMarkBoxes = (
  frame: HTMLIFrameElement | null,
  marks: readonly Mark[],
): Marked => {
  const [ marked, setMarked ] = useState<Marked>(NOTHING);
  const readMarks = useEffectEvent(() => marks);
  // a comment's element never changes, so its number says enough
  const numbers = marks.map(({ number }) => number).join(' ');

  useEffect(() => {
    if (!(numbers && frame)) {
      setMarked(NOTHING);

      return;
    }

    return onEveryLoad(frame, (doc) => {
      const drawnBy = performance.now() + SETTLE_MS;
      let found = new Map<number, Element | undefined>();
      let isStale = true;
      let readAt = 0;
      const changes = new MutationObserver(() => {
        isStale = true;
      });
      changes.observe(doc, EVERY_CHANGE);
      const stop = onEveryLayout(doc, () => {
        const now = performance.now();
        const isDrawn = now >= drawnBy;
        // a comp that animates its style changes in every frame, and its elements do not
        if (isStale && (isDrawn ? now - readAt > READ_MS : true)) {
          found = elementsOf(doc, readMarks());
          isStale = false;
          readAt = now;
        }
        const next: Marked = {
          boxes: new Map(
            [ ...found ].flatMap(([ number, element ]) => {
              const box = boxOf(drawnAround(element));

              return box ? [ [ number, box ] as const ] : [];
            }),
          ),
          drawn: isDrawn
            ? new Map(
                [ ...found ].map(([ number, element ]) => [ number, !!element ]),
              )
            : NOTHING.drawn,
        };
        setMarked((before) => (isSameMarked(before, next) ? before : next));
      });

      return () => {
        changes.disconnect();
        stop?.();
      };
    });
  }, [ frame, numbers ]);

  return marked;
};
const NOTHING: Marked = { boxes: new Map(), drawn: new Map() };
/** a board that changes all the time is read this often at most */
const READ_MS = 200;

/** a closed menu's row or a drawing's title takes no room, so what holds it stands for it */
const drawnAround = (element: Element | undefined) => {
  let one: Element | null = element ?? null;

  while (one) {
    const { height, width } = one.getBoundingClientRect();
    if (width + height > 0) return one;
    one = one.parentElement;
  }

  return null;
};

const elementsOf = (doc: Document, marks: readonly Mark[]) => {
  const { body, elementOf } = drawnParts(doc);

  return new Map(
    marks.map(({ address, number }) => {
      const found = resolve(body, address);

      return [
        number,
        'element' in found ? elementOf.get(found.element) : undefined,
      ];
    }),
  );
};

const isSameMarked = (one: Marked, other: Marked) =>
  one.boxes.size === other.boxes.size &&
  one.drawn.size === other.drawn.size &&
  [ ...one.drawn ].every(([ number, is ]) => other.drawn.get(number) === is) &&
  [ ...one.boxes ].every(([ number, box ]) =>
    isSameBox(box, other.boxes.get(number) ?? null),
  );

/** the element a pointer means at a spot of the board, in board px; a cover board answers too */
export const elementAt = (
  frame: HTMLIFrameElement | null,
  x: number,
  y: number,
): Pointed | undefined => {
  const doc = frame?.contentDocument;
  const hit = doc?.elementFromPoint(x, y);
  if (!(doc && hit)) return undefined;
  const { partOf } = drawnParts(doc);
  let element: Element | null = pointedAt(hit);

  while (element && !partOf.has(element)) element = element.parentElement;
  const part = element && partOf.get(element);
  const box = boxOf(element);

  return part && box ? { box, part } : undefined;
};

export const addressAt = (pointed: Pointed): Address => addressOf(pointed.part);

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
  changes.observe(doc, EVERY_CHANGE);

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
const EVERY_CHANGE = {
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
const isMoving = (doc: Document) =>
  doc
    .getAnimations()
    .some(
      ({ effect, playState, timeline }) =>
        playState === 'running' &&
        timeline === doc.timeline &&
        effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY,
    );

const boxOf = (element: Element | null): ElementBox | null => {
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
export interface ElementBox extends Rect {
  radius: number;
}

/** a comment, as far as a board has to know it */
export interface Mark {
  address: Address;
  number:  number;
}

interface Marked {
  boxes: ReadonlyMap<number, ElementBox>;
  /** whether the drawn board has the comment's element; empty until it is drawn */
  drawn: ReadonlyMap<number, boolean>;
}

export interface Pointed {
  box:  ElementBox;
  part: Part;
}
