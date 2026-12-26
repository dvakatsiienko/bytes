import { useEffect, useEffectEvent, useRef } from 'react';

import type { Highest, Hold } from '../../layout/index.ts';
import type { CanvasView } from '../../wire/index.ts';
import { editDrawing } from '@/canvas/client.ts';
import { besideOf, copiedNow, copiesAt, pastedAt } from '@/canvas/copies.ts';
import type { Copied, Spot } from '@/canvas/copies.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import { ARROW_ALONE, COPIED_ELSEWHERE, NOT_SAVED } from '@/canvas/says.ts';
import { SLOP } from '@/canvas/use-hand.ts';
import type { useNote } from '@/canvas/use-note.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';
import { outboxNow } from '@/outbox';

/** copies of what he picked: beside it, or where he pastes it; then the copy is picked, so one more goes beside that one */
export const useCopies = (given: Given) => {
  const { copied, drawn, file, ids, mouseNow, name, setNote } = given;
  const picked = ids.join(' ');
  /** the copy he made last, until the server told its numbers: a press before that goes on from it all the same */
  const lastRef = useRef<Last>(undefined);
  /** what he copied to paste */
  const boardRef = useRef<Board>(undefined);
  /** his key, until the browser's own copy or paste that comes right after it */
  const wantedRef = useRef<'copy' | 'paste'>(undefined);
  const pickNew = useEffectEvent(() => {
    const last = lastRef.current;
    const made = last && copied?.[ last.edit ];
    if (!made) return;
    lastRef.current = undefined;
    // but for something he picked meanwhile
    if (picked === last.of) given.onMade(made);
  });
  useEffect(() => pickNew(), [ copied ]);

  /** what a copy is made of now, and where that one stands */
  const taken = (): Pick<Last, 'spot' | 'what'> | undefined => {
    const last = lastRef.current;
    const isOn =
      last?.of === picked &&
      !outboxNow().presses.some(
        ({ id, refused }) => id === last.edit && refused !== undefined,
      );
    if (isOn) return last;
    const what = copiedNow(drawn, file, ids);
    if (!what) setNote({ says: ARROW_ALONE });

    return what && { spot: HERE, what };
  };
  const make = (what: Copied, spot: Spot) => {
    const into =
      spot.into === undefined
        ? what.roots.map((root) => root.in)
        : [ spot.into ?? undefined ];
    // the section's own number may change yet
    if (into.some((id) => given.isComing(id))) {
      setNote({ says: NOT_SAVED });

      return false;
    }
    const { edit, hold } = copiesAt(drawn, file, what, spot, given.highest);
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

  const handleCopy = useEffectEvent((event: ClipboardEvent) => {
    if (wantedRef.current !== 'copy') return;
    wantedRef.current = undefined;
    const now = taken();
    if (!now) return;
    const sign = crypto.randomUUID();
    event.clipboardData?.setData(KIND, sign);
    event.preventDefault();
    setNote(undefined);
    boardRef.current = { ...now, mouse: mouseNow(), sign };
  });
  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    if (wantedRef.current !== 'paste') return;
    wantedRef.current = undefined;
    const sign = event.clipboardData?.getData(KIND);
    // words, or a picture
    if (!sign) return;
    const board = boardRef.current;
    if (board?.sign !== sign) return setNote({ says: COPIED_ELSEWHERE });
    const mouse = mouseNow();
    const isResting =
      mouse &&
      board.mouse &&
      Math.hypot(mouse.x - board.mouse.x, mouse.y - board.mouse.y) < SLOP;
    const spot = pastedAt(drawn, file, given.open, board.what, {
      before: board.spot,
      mouse:  mouse && !isResting ? given.toCanvas(mouse) : undefined,
      sight:  given.sightNow(),
    });
    if ('closed' in spot) return given.sayClosed(spot.closed);
    if (make(board.what, spot)) boardRef.current = { ...board, mouse, spot };
  });
  useEffect(() => {
    const copy = (event: ClipboardEvent) => handleCopy(event);
    const paste = (event: ClipboardEvent) => handlePaste(event);
    window.addEventListener('copy', copy);
    window.addEventListener('paste', paste);

    return () => {
      window.removeEventListener('copy', copy);
      window.removeEventListener('paste', paste);
    };
  }, []);

  return {
    copy: () => {
      wantedRef.current = 'copy';
    },
    duplicate: () => {
      const now = taken();
      if (now) make(now.what, besideOf(now.spot));
    },
    paste: () => {
      wantedRef.current = 'paste';
    },
  };
};
const HERE: Spot = { by: { x: 0, y: 0 }, into: undefined };
/** on the clipboard it is a sign alone: what it stands for stays in this window */
const KIND = 'application/x-vellum-parts';

interface Last {
  edit: string;
  /** what was picked as he made it */
  of:   string;
  /** where it stands */
  spot: Spot;
  what: Copied;
}

interface Board extends Pick<Last, 'spot' | 'what'> {
  /** where his mouse was on the screen, as he copied it or pasted it last */
  mouse: Point | undefined;
  sign:  string;
}

interface Given {
  copied:    CanvasView[ 'copied' ] | undefined;
  drawn:     Drawn;
  file:      Parts;
  /** the numbers that were given before */
  highest:   Highest;
  /** nothing else moves for it, beside an open level */
  holdStill: (hold: Hold) => void;
  /** all that is picked */
  ids:       readonly string[];
  isComing:  (id: string | undefined) => boolean;
  /** where his mouse is on the screen, if it is over the drawing */
  mouseNow:  () => Point | undefined;
  name:      string;
  onMade:    (ids: readonly string[]) => void;
  open:      ReadonlySet<string>;
  sayClosed: (level: string) => void;
  setNote:   ReturnType<typeof useNote>[ 1 ];
  /** what he sees, on the canvas */
  sightNow:  () => Rect;
  toCanvas:  (at: Point) => Point | undefined;
}
