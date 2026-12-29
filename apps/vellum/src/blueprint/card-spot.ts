import { overlap, panelSpot, within } from '@/blueprint/panel-spot.ts';
import type { Rect, Size } from '@/geometry';

/**
 * Where the card about a part stands: beside it, over nothing of it and no mark, all in window px. A spot is told by the part's own
 * side, so the card goes along with it in a pan and a zoom. None where the window has no such room.
 */
export const cardSpot = (size: Size, around: Around): CardSpot | undefined => {
  const { lines, never, others, own, room } = around;
  const free = freeOfCard(room);
  const anchor = within(own, free);
  if (!anchor) return undefined;
  const at = panelSpot(size, {
    anchor,
    free,
    lines,
    never:  [ own, ...never ],
    others: others.filter((one) => within(one, free)),
  });
  if (!at.isClear) return undefined;
  const rect = { ...size, x: at.x, y: at.y };
  const gaps = {
    above: own.y - (rect.y + rect.h),
    below: rect.y - (own.y + own.h),
    left:  own.x - (rect.x + rect.w),
    right: rect.x - (own.x + own.w),
  };
  const [ side, gap ] = SIDES.map((one) => [ one, gaps[ one ] ] as const).reduce(
    (best, one) => (one[ 1 ] > best[ 1 ] ? one : best),
  );
  const isAcross = side === 'left' || side === 'right';

  return {
    along: isAcross
      ? rect.y + rect.h / 2 - (own.y + own.h / 2)
      : rect.x + rect.w / 2 - (own.x + own.w / 2),
    gap,
    side,
    under: coveredBy(rect, others),
  };
};

/** the same spot once the part stands elsewhere, or is larger */
export const cardRect = (
  { along, gap, side }: CardSpot,
  own: Rect,
  { h, w }: Size,
): Rect => {
  const [ x, y ] = [ own.x + own.w / 2 - w / 2, own.y + own.h / 2 - h / 2 ];

  switch (side) {
    case 'above':
      return { h, w, x: x + along, y: own.y - gap - h };
    case 'below':
      return { h, w, x: x + along, y: own.y + own.h + gap };
    case 'left':
      return { h, w, x: own.x - gap - w, y: y + along };
    case 'right':
      return { h, w, x: own.x + own.w + gap, y: y + along };
    default:
      return side satisfies never;
  }
};

/** it is whole in the window there and covers no more than it did, so it stays */
export const isStillGood = (spot: CardSpot, size: Size, around: Around) => {
  const { never, others, own, room } = around;
  const rect = cardRect(spot, own, size);
  const free = freeOfCard(room);

  return (
    rect.x >= free.x - 1 &&
    rect.y >= free.y - 1 &&
    rect.x + rect.w <= free.x + free.w + 1 &&
    rect.y + rect.h <= free.y + free.h + 1 &&
    [ own, ...never ].every((one) => overlap(rect, one, 0) === 0) &&
    coveredBy(rect, others) <= spot.under + 1
  );
};

/** where it stands with no room beside its part: at the right, under the head */
export const cornerRect = ({ h, w }: Size, room: Size): Rect => ({
  h,
  w,
  x: room.w - EDGE - w,
  y: HEAD,
});

/** where the picture of a closed level stands: beside its tile, over nothing of it and off the card; none once the tile is out of the window */
export const peekSpot = (
  size: Size,
  { card, foot, others, own, room }: Peeking,
): { x: number; y: number } | undefined => {
  const free = {
    h: room.h - HEAD - foot,
    w: room.w - 2 * EDGE,
    x: EDGE,
    y: HEAD,
  };
  const anchor = within(own, free);
  if (!anchor) return undefined;
  const { isClear, ...at } = panelSpot(size, {
    anchor,
    free,
    never:  [ own, ...(card ? [ card ] : []) ],
    // what lies round it lies under every spot beside it too
    others: others.filter((one) => within(one, free) && !isRound(one, own)),
  });

  return isClear ? at : undefined;
};
export const isRound = (one: Rect, box: Rect) =>
  one.x <= box.x &&
  one.y <= box.y &&
  one.x + one.w >= box.x + box.w &&
  one.y + one.h >= box.y + box.h;

const coveredBy = (rect: Rect, others: readonly Rect[]) =>
  others.reduce((sum, one) => sum + overlap(rect, one, 0), 0);
/** the window less its head and the buttons at its foot */
const freeOfCard = ({ h, w }: Size): Rect => ({
  h: h - HEAD - FOOT,
  w: w - 2 * EDGE,
  x: EDGE,
  y: HEAD,
});
const EDGE = 12;
const HEAD = 72;
const FOOT = 76;
const SIDES = [ 'right', 'left', 'below', 'above' ] as const;

export interface CardSpot {
  /** px from the middle of that side */
  along: number;
  /** px from that side */
  gap:   number;
  side:  (typeof SIDES)[ number ];
  /** so many square px of other parts lay under it when it was chosen */
  under: number;
}

interface Peeking extends Pick<Around, 'others' | 'own' | 'room'> {
  /** the card about a part, which took its spot first */
  card: Rect | undefined;
  /** so much of the window is taken at its foot */
  foot: number;
}

interface Around {
  lines:  readonly Rect[];
  /** nothing of these is covered: marks, the keys of a screen */
  never:  readonly Rect[];
  others: readonly Rect[];
  /** the part with its handles */
  own:    Rect;
  room:   Size;
}
