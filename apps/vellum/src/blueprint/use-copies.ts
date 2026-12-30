import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import type { Highest, Hold } from '../../layout/index.ts';
import type { BlueprintView, CopyEdit } from '../../wire/index.ts';
import { editDrawing } from '@/blueprint/client.ts';
import {
  besideOf,
  copiedNow,
  copiesAt,
  HERE,
  pastedAt,
  placesAt,
} from '@/blueprint/copies.ts';
import type { Copied, Spot } from '@/blueprint/copies.ts';
import { GRID, seenAfter } from '@/blueprint/hand.ts';
import type { Held } from '@/blueprint/hand.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import {
  ARROW_ALONE,
  COPIED_ELSEWHERE,
  NOT_SAVED,
  PART_NOT_SAVED,
  saysCut,
} from '@/blueprint/says.ts';
import { SLOP } from '@/blueprint/use-hand.ts';
import type { useNote } from '@/blueprint/use-note.ts';
import type { useSeveral } from '@/blueprint/use-several.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import { isTyping } from '@/nav';
import { isStep, outboxNow } from '@/outbox';

/** copies of what he picked: beside it, where he pastes it or where his mouse takes it; then the copy is picked, so one more goes beside that one. What he cut is moved, and stands dimmed till then */
export const useCopies = (given: Given) => {
  const { copied, drawing, drawn, file, ids, mouseNow, name, open, setNote } =
    given;
  const picked = ids.join(' ');
  /** the copy he made last, until the server told its numbers: a press before that goes on from it all the same */
  const lastRef = useRef<Last>(undefined);
  /** what he copied to paste */
  const screenRef = useRef<Screen>(undefined);
  /** his key, until the browser's own copy or paste that comes right after it */
  const wantedRef = useRef<{ at: number; is: string }>(undefined);
  const want = (is: 'copy' | 'cut' | 'paste') => {
    wantedRef.current = { at: performance.now(), is };
  };
  /** ⌃C is a key too, and no copy comes after it: the next one in a line is for the words there */
  const isWanted = (event: ClipboardEvent) => {
    const wanted = wantedRef.current;
    wantedRef.current = undefined;

    return (
      wanted?.is === event.type &&
      performance.now() - wanted.at < WANTED_MS &&
      !isTyping(event.target)
    );
  };
  const [ cutIds, setCutIds ] = useState<{
    drawing: number;
    ids:     readonly string[];
  }>();
  const cut: ReadonlySet<string> = useMemo(
    () =>
      new Set(
        cutIds?.drawing === drawing
          ? cutIds.ids.filter((id) => file.has(id))
          : [],
      ),
    [ cutIds, drawing, file ],
  );
  const pickNew = useEffectEvent(() => {
    const last = lastRef.current;
    const made = last && copied?.[ last.edit ];
    if (!made || last.isTold) return;
    // a press before the new ones are picked still goes on from it
    last.isTold = true;
    // but for something he picked meanwhile, or a step back that is on its way
    const there = made.filter((id) => file.has(id));
    const isOver = outboxNow().presses.some(isStep);
    if (picked === last.of && there.length > 0 && !isOver) given.onMade(there);
    else lastRef.current = undefined;
  });
  useEffect(() => pickNew(), [ copied ]);
  useEffect(() => {
    const last = lastRef.current;
    if (last?.isTold || last?.of !== picked) lastRef.current = undefined;
  }, [ picked ]);

  /** what a copy is made of now, and where that one stands */
  const taken = (): Pick<Last, 'spot' | 'what'> | undefined => {
    const last = lastRef.current;
    const { gone, presses } = outboxNow();
    // one that was refused, or thrown away since, is none
    const isOn =
      last?.of === picked &&
      (last.isTold ||
        [ ...gone.map(({ press }) => press), ...presses ].some(
          ({ id, refused }) => id === last.edit && refused === undefined,
        ));
    if (isOn) return last;
    const what = copiedNow(drawn, file, ids);
    if (!what) setNote({ says: ARROW_ALONE });

    return what && { spot: HERE, what };
  };
  const canTake = (roots: CopyEdit[ 'roots' ]) => {
    // the section's own number may change yet
    const isKnown = !roots.some((root) => given.isComing(root.in ?? undefined));
    if (!isKnown) setNote({ says: NOT_SAVED });

    return isKnown;
  };
  const make = (
    what: Copied,
    spot: Spot,
    roots = placesAt(drawn, what, spot),
  ) => {
    if (!canTake(roots)) return false;
    const { edit, hold } = copiesAt(
      drawn,
      file,
      what.parts,
      roots,
      given.highest,
    );
    given.holdStill(hold);
    setNote(undefined);
    lastRef.current = {
      edit: editDrawing(name, edit),
      of:   picked,
      spot,
      what,
    };

    return true;
  };

  const move = (what: Copied, spot: Spot) => {
    const roots = placesAt(drawn, what, spot);
    if (!canTake(roots)) return false;
    if (spot !== HERE) {
      const isSent =
        given.move(
          roots.map(({ at, id, in: into }) => ({
            at,
            does: 'move',
            in:   into,
            part: id,
          })),
        ) !== undefined;
      if (!isSent) return false;
      given.holdStill(seenAfter(drawn, file, open, roots).hold());
    }
    setNote(undefined);
    setCutIds(undefined);
    given.onMade(roots.map(({ id }) => id));

    return true;
  };

  const handleCopy = useEffectEvent((event: ClipboardEvent) => {
    if (!isWanted(event)) return;
    const isCut = event.type === 'cut';
    const now = taken();
    if (!now) return;
    // it is the copy he means, and that has no number yet
    if (isCut && now === lastRef.current)
      return setNote({ says: PART_NOT_SAVED });
    const sign = crypto.randomUUID();
    event.clipboardData?.setData(KIND, sign);
    event.preventDefault();
    setNote(isCut ? { says: saysCut() } : undefined);
    setCutIds(
      isCut ? { drawing, ids: now.what.roots.map(({ id }) => id) } : undefined,
    );
    screenRef.current = { ...now, isCut, mouse: mouseNow(), sign };
  });
  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    if (!isWanted(event)) return;
    const sign = event.clipboardData?.getData(KIND);
    // words, or a picture
    if (!sign) return;
    const screen = screenRef.current;
    if (screen?.sign !== sign) return setNote({ says: COPIED_ELSEWHERE });
    // he left it where it was, or it is gone
    if (screen.isCut && cut.size === 0) return;
    const what = screen.isCut
      ? {
          ...screen.what,
          roots: screen.what.roots.filter(({ id }) => cut.has(id)),
        }
      : screen.what;
    const mouse = mouseNow();
    const isResting =
      mouse &&
      screen.mouse &&
      Math.hypot(mouse.x - screen.mouse.x, mouse.y - screen.mouse.y) < SLOP;
    const spot = pastedAt(drawn, file, open, what, {
      mouse:   mouse && !isResting ? given.toCanvas(mouse) : undefined,
      resting: screen.isCut ? HERE : besideOf(screen.spot),
      sight:   given.sightNow(),
    });
    if ('closed' in spot) return given.sayClosed(spot.closed);
    const isDone = screen.isCut ? move(what, spot) : make(what, spot);
    // one more ⌘V makes a copy of what he moved
    if (isDone) screenRef.current = { ...screen, isCut: false, mouse, spot };
  });
  useEffect(() => {
    const copy = (event: ClipboardEvent) => handleCopy(event);
    const paste = (event: ClipboardEvent) => handlePaste(event);
    window.addEventListener('copy', copy);
    window.addEventListener('cut', copy);
    window.addEventListener('paste', paste);

    return () => {
      window.removeEventListener('copy', copy);
      window.removeEventListener('cut', copy);
      window.removeEventListener('paste', paste);
    };
  }, []);

  return {
    copy:   () => want('copy'),
    cut:    () => want('cut'),
    /** what stands dimmed till he pastes it */
    cutNow: cut,
    /** a drag with ⌥ is over: the first ones stayed where they are */
    drop:   ({ others = [], ...first }: Held) => {
      const roots = [ first, ...others ];
      const what = copiedNow(
        drawn,
        file,
        roots.map(({ id }) => id),
      );
      const was = drawn.rects.get(first.id);
      if (!what || !was) return false;
      const by = { x: first.rect.x - was.x, y: first.rect.y - was.y };
      // back on the first one it is none
      if (Math.hypot(by.x, by.y) < GRID) return false;

      return make(
        what,
        {
          by,
          into: others.length === 0 ? first.in : undefined,
        },
        roots.map(({ at, id, in: into }) => ({ at, id, in: into })),
      );
    },
    duplicate: () => {
      const now = taken();
      if (now) make(now.what, besideOf(now.spot));
    },
    /** he leaves it where it is */
    endCut: () => {
      setNote(undefined);
      setCutIds(undefined);
    },
    paste: () => want('paste'),
  };
};
/** the browser's own copy comes a moment after the key */
const WANTED_MS = 1000;
/** on the clipboard it is a sign alone: what it stands for stays in this window */
const KIND = 'application/x-vellum-parts';

interface Last {
  edit:    string;
  /** its numbers are here */
  isTold?: boolean;
  /** what was picked as he made it */
  of:      string;
  /** where it stands */
  spot:    Spot;
  what:    Copied;
}

interface Screen extends Pick<Last, 'spot' | 'what'> {
  /** it is to be moved */
  isCut: boolean;
  /** where his mouse was in the window, as he copied it or pasted it last */
  mouse: Point | undefined;
  sign:  string;
}

interface Given {
  copied:    BlueprintView[ 'copied' ] | undefined;
  /** which of the drawings that had this name it is */
  drawing:   number;
  drawn:     Drawn;
  file:      Parts;
  /** the numbers that were given before */
  highest:   Highest;
  /** nothing else moves for it, beside an open level */
  holdStill: (hold: Hold) => void;
  /** all that is picked */
  ids:       readonly string[];
  isComing:  (id: string | undefined) => boolean;
  /** where his mouse is in the window, if it is over the drawing */
  mouseNow:  () => Point | undefined;
  move:      ReturnType<typeof useSeveral>[ 'move' ];
  name:      string;
  onMade:    (ids: readonly string[]) => void;
  open:      ReadonlySet<string>;
  sayClosed: (level: string) => void;
  setNote:   ReturnType<typeof useNote>[ 1 ];
  /** what he sees, on the canvas */
  sightNow:  () => Rect;
  toCanvas:  (at: Point) => Point | undefined;
}
