import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type {
  Address,
  ElementBox,
  FromBoard,
  ToBoard,
} from '../../wire/index.ts';
import { heardFrom } from '@/board/heard.ts';
import { letterOf } from '@/nav';
import { turnFilesOver } from '@/pictures';

/**
 * A board's frame from the outside. It has no origin of its own (ADR-0007), so
 * vellum's script in it, `src/in-board/`, looks and tells; the board can tell
 * the same falsely. So it is believed about itself alone, and never answers for him.
 */
export const useBoardFrame = (
  frame: HTMLIFrameElement | null,
  options: BoardFrameOptions,
) => {
  const { isLive, marks, pinId, src } = options;
  const [ pin, setPin ] = useState<(ElementBox & { id: string }) | null>(null);
  const [ marked, setMarked ] = useState<Marked>(NOTHING);
  /** the last watch it was given: what answers an older one, or a page that is gone, is dropped */
  const watchRef = useRef(0);
  const askRef = useRef(0);
  const asksRef = useRef(
    new Map<number, (said: Pointed | undefined) => void>(),
  );
  // a comment's element never changes, so its number says enough
  const numbers = marks.map(({ number }) => number).join(' ');

  const say = (message: ToBoard) =>
    // it has no origin to name; only its own job's words are in it
    frame?.contentWindow?.postMessage(message, '*');
  const watch = () => {
    watchRef.current += 1;
    say({
      is:    'watch',
      marks: marks.map(({ address, number }) => ({ address, number })),
      pin:   pinId,
      watch: watchRef.current,
    });
  };
  const watchAnew = useEffectEvent(watch);

  const handleBoxes = (said: Extract<FromBoard, { is: 'boxes' }>) => {
    if (said.watch !== watchRef.current) return;
    const asked = new Set(marks.map(({ number }) => number));
    const next: Marked = {
      boxes: new Map(said.marks.filter(([ number ]) => asked.has(number))),
      drawn: new Map(said.drawn.filter(([ number ]) => asked.has(number))),
    };
    setMarked((before) => (isSameMarked(before, next) ? before : next));
    const box = pinId === undefined ? null : said.pin;
    const nextPin = box && pinId !== undefined ? { ...box, id: pinId } : null;
    setPin((before) =>
      isSameBox(before, nextPin) && before?.id === nextPin?.id
        ? before
        : nextPin,
    );
  };

  /** a key out of a board moves or opens and never answers, and only from the board that has his keys */
  const handleKey = (said: Extract<FromBoard, { is: 'key' }>) => {
    if (!isLive || document.activeElement !== frame) return;
    if (said.key === 'Escape') return options.onEscape();
    const key = letterOf(said);
    // half a line is open: a move would leave it, or change which ask his next key means
    if (!MOVES.test(key) || hasHalfLine()) return;
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key, repeat: said.repeat }),
    );
  };

  const home = useRef<Home>({ tries: 0 });
  /** a frame that left its board is sent back to it, each time a little later while it does not stay */
  const bringBack = () => {
    const { current } = home;
    clearTimeout(current.back);
    clearTimeout(current.stays);
    current.back = setTimeout(
      () => frame?.contentWindow?.location.replace(src),
      current.tries === 0 ? 0 : Math.min(250 * 2 ** current.tries, LONGEST_MS),
    );
    current.tries += 1;
  };
  const bringBackLate = useEffectEvent(bringBack);
  const handleHere = (said: Extract<FromBoard, { is: 'here' }>) => {
    const { current } = home;
    clearTimeout(current.wait);
    if (said.path !== new URL(src, location.href).pathname) {
      // the page it loads now is not the one that is awaited
      current.isHeard = !said.isLoaded;

      return bringBack();
    }
    clearTimeout(current.back);
    clearTimeout(current.stays);
    current.stays = setTimeout(() => {
      current.tries = 0;
    }, STAYS_MS);
    // its load is still to come
    current.isHeard = !said.isLoaded && !current.isLoaded;
    current.isLoaded = false;
    watch();
  };

  const hear = useEffectEvent(({ data, source }: MessageEvent) => {
    if (!frame || source !== frame.contentWindow) return;
    const said = heardFrom(data);

    switch (said?.is) {
      case 'boxes':
        return handleBoxes(said);
      case 'element': {
        const { address, ask, box } = said;
        const answer = asksRef.current.get(ask);
        asksRef.current.delete(ask);

        return answer?.(box ? { address, box } : undefined);
      }
      case 'files':
        return isLive ? turnFilesOver(said.isOver) : undefined;
      case 'here':
        return handleHere(said);
      case 'key':
        return handleKey(said);
      default:
        return undefined;
    }
  });

  useEffect(() => {
    if (!frame) return;
    const { current } = home;
    const listen = (event: MessageEvent) => hear(event);
    // every page our script runs in says so before it is loaded; one that does not is no board
    const handleLoad = () => {
      if (current.isHeard) {
        current.isHeard = false;

        return;
      }
      current.isLoaded = true;
      clearTimeout(current.wait);
      current.wait = setTimeout(() => {
        current.isLoaded = false;
        bringBackLate();
      }, HERE_MS);
    };
    window.addEventListener('message', listen);
    frame.addEventListener('load', handleLoad);
    frame.contentWindow?.postMessage({ is: 'who' } satisfies ToBoard, '*');

    return () => {
      window.removeEventListener('message', listen);
      frame.removeEventListener('load', handleLoad);
      clearTimeout(current.back);
      clearTimeout(current.stays);
      clearTimeout(current.wait);
      current.isHeard = false;
      current.isLoaded = false;
    };
  }, [ frame ]);

  useEffect(() => {
    if (frame) watchAnew();
  }, [ frame, numbers, pinId ]);

  useEffect(() => {
    if (isLive) frame?.focus();
  }, [ frame, isLive ]);

  /** the element at a spot of the board, in board px; nothing when it does not say in time */
  const elementAt = (x: number, y: number, isPress: boolean) =>
    new Promise<Pointed | undefined>((resolve) => {
      askRef.current += 1;
      const ask = askRef.current;
      const { current } = asksRef;
      current.set(ask, resolve);
      setTimeout(() => {
        current.delete(ask);
        resolve(undefined);
      }, ANSWER_MS);
      say({ ask, is: 'at', isPress, x, y });
    });

  return { ...marked, elementAt, pin: pinId === undefined ? null : pin };
};

const NOTHING: Marked = { boxes: new Map(), drawn: new Map() };
/** what a key out of a board may do: comment, step, the panel, the keys */
const MOVES = /^[cjkp?]$/u;
/** a page that is loaded and has not said by then that it is a board is none */
const HERE_MS = 400;
/** a board that stands this long is not one that leaves by itself */
const STAYS_MS = 5000;
const LONGEST_MS = 8000;
const ANSWER_MS = 1000;

const hasHalfLine = () =>
  [ ...document.querySelectorAll('textarea') ].some(
    ({ value }) => value.trim() !== '',
  );

const isSameMarked = (one: Marked, other: Marked) =>
  one.boxes.size === other.boxes.size &&
  one.drawn.size === other.drawn.size &&
  [ ...one.drawn ].every(([ number, is ]) => other.drawn.get(number) === is) &&
  [ ...one.boxes ].every(([ number, box ]) =>
    isSameBox(box, other.boxes.get(number) ?? null),
  );

const isSameBox = (one: ElementBox | null, other: ElementBox | null) =>
  one === other ||
  (one !== null &&
    other !== null &&
    one.x === other.x &&
    one.y === other.y &&
    one.w === other.w &&
    one.h === other.h &&
    one.radius === other.radius);

/** a comment, as far as a board has to know it */
export interface Mark {
  address: Address;
  number:  number;
}

export interface Pointed {
  /** for a press alone */
  address: Address | undefined;
  box:     ElementBox;
}

interface BoardFrameOptions {
  isLive:   boolean;
  marks:    readonly Mark[];
  onEscape: () => void;
  pinId:    string | undefined;
  /** the board itself; a frame that left it is sent back there */
  src:      string;
}

interface Marked {
  boxes: ReadonlyMap<number, ElementBox>;
  /** whether the drawn board has the comment's element; empty until it is drawn */
  drawn: ReadonlyMap<number, boolean>;
}

type Timer = ReturnType<typeof setTimeout>;

interface Home {
  back?:     Timer;
  /** the page that loads now said that it is a board */
  isHeard?:  boolean;
  /** one is loaded and has said nothing yet */
  isLoaded?: boolean;
  stays?:    Timer;
  tries:     number;
  wait?:     Timer;
}
