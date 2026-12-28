import type { ElementBox, FromScreen, ToScreen } from '../../wire/index.ts';
import { addressOf, resolve } from '../../wire/index.ts';
import { drawnParts, pointedAt } from '@/in-screen/drawn.ts';
import { EVERY_CHANGE, onEveryLayout, SETTLE_MS } from '@/in-screen/layout.ts';

/**
 * Runs in every screen, before its own script: a screen has no origin (ADR-0007),
 * so vellum's page can't look in, and this looks for it. It shares the screen's
 * window, so the screen can say all of this too, and falsely: the page knows.
 */

const page = location.origin;
const tell = (message: FromScreen) => parent.postMessage(message, page);

const here = () =>
  tell({
    is:       'here',
    isLoaded: document.readyState === 'complete',
    path:     location.pathname,
  });

let watched: Extract<ToScreen, { is: 'watch' }> | undefined;
let lookAgain: (() => void) | undefined;
let isStale = true;
let readAt = 0;
let last = '';

/** follows the pin and the commented elements; what does not change is not told twice */
const follow = () => {
  const drawnBy = performance.now() + SETTLE_MS;
  let found = new Map<number, Element | undefined>();
  new MutationObserver(() => {
    isStale = true;
  }).observe(document, EVERY_CHANGE);

  return onEveryLayout(() => {
    if (!watched) return;
    const now = performance.now();
    const isDrawn = now >= drawnBy;
    // a comp that animates its style changes in every frame, and its elements do not
    if (isStale && (!isDrawn || now - readAt > READ_MS)) {
      found = elementsOf(watched.marks);
      isStale = false;
      readAt = now;
    }
    const { pin, watch } = watched;
    const boxes: FromScreen = {
      drawn: isDrawn
        ? [ ...found ].map(([ number, element ]) => [ number, !!element ] as const)
        : [],
      is:    'boxes',
      marks: [ ...found ].flatMap(([ number, element ]) => {
        const box = boxOf(drawnAround(element));

        return box ? [ [ number, box ] as const ] : [];
      }),
      pin: pin === undefined ? null : boxOf(document.getElementById(pin)),
      watch,
    };
    const said = JSON.stringify(boxes);
    if (said === last) return;
    last = said;
    tell(boxes);
  });
};
/** a screen that changes all the time is read this often at most */
const READ_MS = 200;

const elementsOf = (marks: NonNullable<typeof watched>[ 'marks' ]) => {
  if (marks.length === 0) return new Map<number, Element | undefined>();
  const { body, elementOf } = drawnParts(document);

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

/** the element a pointer means at a spot of the screen; a cover screen answers too */
const elementAt = ({ ask, isPress, x, y }: Extract<ToScreen, { is: 'at' }>) => {
  const nothing: FromScreen = { ask, box: null, is: 'element' };
  const hit = document.elementFromPoint(x, y);
  if (!hit) return nothing;
  const { partOf } = drawnParts(document);
  let element: Element | null = pointedAt(hit);

  while (element && !partOf.has(element)) element = element.parentElement;
  const part = element && partOf.get(element);
  if (!part) return nothing;

  return {
    address: isPress ? addressOf(part) : undefined,
    ask,
    box:     boxOf(element),
    is:      'element',
  } satisfies FromScreen;
};

const boxOf = (element: Element | null): ElementBox | null => {
  if (!element) return null;
  const { height, left, top, width } = element.getBoundingClientRect();

  return {
    h:      height,
    // a pill's radius is written as any large number
    radius: Math.min(
      Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0,
      width + height,
    ),
    w: width,
    x: left,
    y: top,
  };
};

const begin = () => {
  if (lookAgain) lookAgain();
  else lookAgain = follow();
};

const hear = ({ data, origin, source }: MessageEvent) => {
  if (source !== parent || origin !== page) return;
  const said = data as ToScreen;

  switch (said.is) {
    case 'at':
      tell(elementAt(said));
      break;
    case 'watch':
      watched = said;
      isStale = true;
      readAt = 0;
      last = '';
      if (document.readyState === 'complete') begin();
      else addEventListener('load', begin, { once: true });
      break;
    case 'who':
      here();
      break;
    default:
      said satisfies never;
  }
};

/** a key the screen did not take and nobody types there; the page says which of them count */
const passKey = (event: KeyboardEvent) => {
  const { altKey, code, ctrlKey, isComposing, key, metaKey, repeat, target } =
    event;
  const isEscape = key === 'Escape';
  if (
    isComposing ||
    (!isEscape &&
      (altKey ||
        ctrlKey ||
        metaKey ||
        (target instanceof Element && target.closest(TYPED_IN))))
  )
    return;
  // this hears it first: the screen's own listeners say later whether they took it
  setTimeout(() => {
    if (isEscape || !event.defaultPrevented)
      tell({ code, is: 'key', key, repeat });
  });
};
const TYPED_IN =
  'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]';

/** the comp's own links go nowhere here: the speak logo points at «/», which is vellum itself */
const holdLink = (event: Event) => {
  if (event.target instanceof Element && event.target.closest('a[href], form'))
    event.preventDefault();
};

/** over a live screen a file never passes the page itself, and one that lands would lead the frame to it */
const holdFiles = (event: DragEvent) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'none';
  tell({ is: 'files', isOver: event.type === 'dragover' });
};

// in a tab of its own there is nobody to tell
if (parent !== window) {
  addEventListener('message', hear);
  addEventListener('keydown', passKey);
  addEventListener('click', holdLink, true);
  addEventListener('submit', holdLink, true);
  addEventListener('dragover', holdFiles, true);
  addEventListener('drop', holdFiles, true);
  document.currentScript?.remove();
  here();
}
