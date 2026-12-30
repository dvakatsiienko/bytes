import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type {
  Address,
  ElementBox,
  FromScreen,
  ToScreen,
} from '../../wire/index.ts';
import { goesOutOfScreen, isKeyOf } from '@/keys';
import { giveKeysToScreen, holdPresses, letterOf, takeKeysBack } from '@/nav';
import { turnFilesOver } from '@/pictures';
import { heardFrom } from '@/screen/heard.ts';

/**
 * A screen's frame from the outside. It has no origin of its own (ADR-0007), so
 * vellum's script in it, `src/in-screen/`, looks and tells; the screen can tell
 * the same falsely. So it is believed about itself alone, and never answers for him.
 */
export const useScreenFrame = (
  frame: HTMLIFrameElement | null,
  options: ScreenFrameOptions,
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

  /** the one of this moment: a question can wait over a new revision */
  const frameRef = useRef(frame);
  const say = (message: ToScreen) =>
    // it has no origin to name; only its own design's words are in it
    frameRef.current?.contentWindow?.postMessage(message, '*');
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

  const handleBoxes = (said: Extract<FromScreen, { is: 'boxes' }>) => {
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

  /** a key out of a screen moves or opens and never answers, and only from the screen that has his keys */
  const handleKey = (said: Extract<FromScreen, { is: 'key' }>) => {
    if (!isLive || document.activeElement !== frame) return;
    if (said.key === 'Escape') return options.onLeave();
    const key = letterOf(said);
    // half a line is open: a move would leave it, or change which decision his next key means
    if (!goesOutOfScreen(key) || hasHalfLine()) return;
    const { pathname } = location;
    const press = new KeyboardEvent('keydown', { key, repeat: said.repeat });
    window.dispatchEvent(press);
    // the ask that is open now is one the screen chose
    giveKeysToScreen();
    // any of them can put another button under his hand, but the comment pointer's alone, which only waits for a press
    if (
      location.pathname !== pathname ||
      (!isKeyOf(press, 'comment') && !said.repeat)
    )
      holdPresses();
  };

  const home = useRef<Home>({ tries: 0 });
  /** a frame that left its screen is sent back to it, each time a little later while it does not stay */
  const bringBack = () => {
    const { current } = home;
    clearTimeout(current.stays);
    // it can say that it left as often as it likes: that puts nothing off
    if (current.back !== undefined) return;
    current.back = setTimeout(
      () => {
        current.back = undefined;
        current.tries += 1;
        current.isSettled = false;
        frame?.contentWindow?.location.replace(src);
      },
      current.tries === 0 ? 0 : Math.min(250 * 2 ** current.tries, LONGEST_MS),
    );
  };
  const bringBackLate = useEffectEvent(bringBack);
  const leaveLate = useEffectEvent(() => options.onLeave());
  const handleHere = (said: Extract<FromScreen, { is: 'here' }>) => {
    const { current } = home;
    clearTimeout(current.wait);
    if (said.path !== new URL(src, location.href).pathname) return bringBack();
    clearTimeout(current.back);
    current.back = undefined;
    clearTimeout(current.stays);
    current.stays = setTimeout(() => {
      current.tries = 0;
    }, STAYS_MS);
    if (said.isLoaded) current.isSettled = true;
    else current.isHeard = true;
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
    // a page our script runs in says so before it is loaded; one that says nothing is no screen
    const handleLoad = () => {
      clearTimeout(current.wait);
      current.wait = setTimeout(
        () => bringBackLate(),
        // it said so already, unless it left before it was loaded: a busy one gets time to say it again, but not one that stood here before
        current.isHeard && !current.isSettled
          ? BUSY_MS * 2 ** current.tries
          : HERE_MS,
      );
      current.isHeard = false;
      say({ is: 'who' });
    };
    frameRef.current = frame;
    const asks = asksRef.current;
    window.addEventListener('message', listen);
    frame.addEventListener('load', handleLoad);
    say({ is: 'who' });

    return () => {
      window.removeEventListener('message', listen);
      frame.removeEventListener('load', handleLoad);
      clearTimeout(current.back);
      clearTimeout(current.stays);
      clearTimeout(current.wait);
      home.current = { tries: current.tries };

      for (const answer of asks.values()) answer(undefined);
      asks.clear();
    };
  }, [ frame ]);

  useEffect(() => {
    if (frame) watchAnew();
  }, [ frame, numbers, pinId ]);

  useEffect(() => {
    if (!(isLive && frame)) return;
    giveKeysToScreen({ frame, leave: () => leaveLate() });
    frame.focus();

    return takeKeysBack;
  }, [ frame, isLive ]);

  /** the element at a spot of the screen, in the screen's own px; nothing when it does not say in time */
  const elementAt = (x: number, y: number, isPress: boolean) =>
    new Promise<Pointed | undefined>((resolve) => {
      askRef.current += 1;
      const ask = askRef.current;
      const { current } = asksRef;
      current.set(ask, resolve);
      setTimeout(
        () => {
          current.delete(ask);
          resolve(undefined);
        },
        isPress ? PRESS_MS : ANSWER_MS,
      );
      say({ ask, is: 'at', isPress, x, y });
    });

  return { ...marked, elementAt, pin: pinId === undefined ? null : pin };
};

const NOTHING: Marked = { boxes: new Map(), drawn: new Map() };
/** a page that is loaded and has not said by then that it is a screen is none */
const HERE_MS = 400;
/** a screen that stands this long is not one that leaves by itself */
const STAYS_MS = 5000;
const LONGEST_MS = 8000;
const BUSY_MS = 3000;
const ANSWER_MS = 1000;
/** a screen that still draws itself answers late, and a press must not be lost for that */
const PRESS_MS = 6000;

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

/** a comment, as far as a screen has to know it */
interface Mark {
  address: Address;
  number:  number;
}

export interface Pointed {
  /** for a press alone */
  address: Address | undefined;
  box:     ElementBox;
}

interface ScreenFrameOptions {
  isLive:  boolean;
  marks:   readonly Mark[];
  /** he left it, by Esc or by going on elsewhere */
  onLeave: () => void;
  pinId:   string | undefined;
  /** the screen itself; a frame that left it is sent back there */
  src:     string;
}

interface Marked {
  boxes: ReadonlyMap<number, ElementBox>;
  /** whether the drawn screen has the comment's element; empty until it is drawn */
  drawn: ReadonlyMap<number, boolean>;
}

type Timer = ReturnType<typeof setTimeout>;

interface Home {
  back?:      Timer | undefined;
  /** the page that loads now said that it is a screen */
  isHeard?:   boolean;
  /** the screen stood here whole since it was last sent here */
  isSettled?: boolean;
  stays?:     Timer;
  tries:      number;
  wait?:      Timer;
}
