import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { cardSpot, isStillGood } from '@/blueprint/card-spot.ts';
import type { CardSpot } from '@/blueprint/card-spot.ts';
import { markRect, marksAt } from '@/blueprint/marks';
import type { MarksProps } from '@/blueprint/marks';
import { piecesOf, withHandles } from '@/blueprint/panel-spot.ts';
import type { Drawn, Shown } from '@/blueprint/view.ts';
import { isNarrow } from '@/blueprint/view.ts';
import type { Rect, Size, View } from '@/geometry';

/** where the card about the picked part stands; it is chosen anew only once the view rests and its old spot is no good any more */
export const useCard = (given: Given) => {
  const { cornerRef, deskRef, drawn, isAwake, isInHand, lit, marks, selected } =
    given;
  const cardRef = useRef<HTMLElement>(null);
  const placeRef = useRef<CardPlace>(undefined);
  const [ place, setPlace ] = useState<CardPlace>();
  /** `isAnew`: the window is another size, so the corner may be needless */
  const choose = (isAnew = false) => {
    const card = cardRef.current;
    const view = given.viewNow();
    const box = lit === undefined ? undefined : drawn.rects.get(lit);
    if (!card || !view || !box || !selected || isInHand) return;
    const room = given.sizeNow();
    const size = { h: card.offsetHeight, w: card.offsetWidth };
    const put = (spot: CardSpot | undefined, isCorner: boolean) => {
      placeRef.current = { of: selected, size, spot };
      setPlace(placeRef.current);
      cornerRef.current = isCorner ? selected : undefined;
      given.onRoom();
    };
    if (isNarrow(room) || isAwake) return put(undefined, false);
    // the view made room for it there, and that is no reason to leave
    if (
      !isAnew &&
      cornerRef.current === selected &&
      given.shownNow() === 'part'
    )
      return put(undefined, true);
    const { scale, x, y } = view;
    const inWindow = (one: Rect): Rect => ({
      h: one.h * scale,
      w: one.w * scale,
      x: one.x * scale + x,
      y: one.y * scale + y,
    });
    const own = withHandles(inWindow(box));
    const bar =
      deskRef.current?.querySelector<HTMLElement>('[data-screen-bar]');
    const around = {
      lines: [ ...drawn.near.routes.values() ].flatMap(({ corners, words }) =>
        [ ...piecesOf(corners), ...(words ? [ words ] : []) ].map(inWindow),
      ),
      never: [
        ...(marks ? marksAt(marks, scale) : []).map((mark) => {
          const rect = markRect(mark);

          return { ...rect, x: rect.x + x, y: rect.y + y };
        }),
        ...(bar ? [ underPart(inWindow(box), bar, room) ] : []),
      ],
      // what it lies in is under it anyway
      others: [ ...drawn.near.rects ].flatMap(([ id, one ]) =>
        id === lit || isRound(one, box) ? [] : [ inWindow(one) ],
      ),
      own,
      room,
    };
    const was = placeRef.current;
    const spot =
      was?.of === selected && was.spot && isStillGood(was.spot, size, around)
        ? was.spot
        : cardSpot(size, around);
    put(spot, spot === undefined);
  };
  const chooseNow = useEffectEvent(() => choose());
  const comments = marks?.comments;
  useEffect(
    () => chooseNow(),
    [ selected, lit, drawn, comments, isInHand, isAwake, given.isThere ],
  );

  return {
    cardRef,
    choose,
    place: place?.of === selected ? place : undefined,
  };
};

const isRound = (one: Rect, box: Rect) =>
  one.x <= box.x &&
  one.y <= box.y &&
  one.x + one.w >= box.x + box.w &&
  one.y + one.h >= box.y + box.h;
/** the keys of a picked screen, once the view is there: `ScreenBar` places them so */
const underPart = (box: Rect, bar: HTMLElement, room: Size): Rect => {
  const { offsetHeight: h, offsetWidth: w } = bar;

  return {
    h,
    w,
    x: Math.min(room.w - w, Math.max(0, box.x + box.w / 2 - w / 2)),
    y: Math.min(room.h - 128, Math.max(72, box.y + box.h + 20)),
  };
};

/** chosen for one pick; with no spot it stands in the corner */
export interface CardPlace {
  of:   string;
  size: Size;
  spot: CardSpot | undefined;
}

interface Given {
  /** the pick whose card found no spot, so the view keeps room for it at the right */
  cornerRef: RefObject<string | undefined>;
  deskRef:   RefObject<HTMLElement | null>;
  drawn:     Drawn;
  isAwake:   boolean;
  /** a part is in his hand, and the card is away till he lets go */
  isInHand:  boolean;
  /** there is a card */
  isThere:   boolean;
  /** what stands for the picked part, a closed level over it maybe */
  lit:       string | undefined;
  marks:     MarksProps | undefined;
  onRoom:    () => void;
  selected:  string | undefined;
  shownNow:  () => Shown;
  sizeNow:   () => Size;
  viewNow:   () => View | undefined;
}
