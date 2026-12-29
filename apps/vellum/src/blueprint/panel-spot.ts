import type { Point } from '@/blueprint/place.ts';
import type { Rect, Size } from '@/geometry';

/**
 * Where the panel of the picked part stands: beside it, as near as there is room, all in window px. It covers nothing of that part and no
 * mark as long as any spot in the window allows it, and other parts and arrows only where the room beside them is too small.
 */
export const panelSpot = (
  size: Size,
  { anchor, free, lines = [], never, others }: Around,
): Point & { isClear: boolean } => {
  let best: { cost: number; spot: Point } | undefined;
  const [ least, most ] = [
    { x: free.x, y: free.y },
    {
      x: Math.max(free.x, free.x + free.w - size.w),
      y: Math.max(free.y, free.y + free.h - size.h),
    },
  ];
  const middle = {
    x: anchor.x + anchor.w / 2 - size.w / 2,
    y: anchor.y + anchor.h / 2 - size.h / 2,
  };

  // from below it round to its other sides, and further out; a large one's sides may be out of that reach
  for (const [ x, y ] of [
    ...STEPS.map(
      ([ across, down ]) =>
        [ middle.x + across * STEP, middle.y + down * STEP ] as const,
    ),
    ...besideOf(anchor, size, middle),
  ]) {
    const at = {
      x: clamp(x, least.x, most.x),
      y: clamp(y, least.y, most.y),
    };
    const rect = { ...at, ...size };
    const far =
      Math.hypot(at.x - middle.x, at.y - middle.y) +
      (at.y < middle.y ? STEP / 2 : 0);
    if (best && far >= best.cost) continue;
    const cost =
      far +
      never.reduce(
        (sum, one) => sum + (overlap(rect, one, AIR) > 0 ? NEVER : 0),
        0,
      ) +
      others.reduce((sum, one) => sum + overlap(rect, one, 0) / AREA, 0) +
      (lines.some((one) => overlap(rect, one, AIR) > 0) ? LINE : 0);
    if (!best || cost < best.cost) best = { cost, spot: at };
  }

  const hasRoom = free.w >= size.w && free.h >= size.h;

  return {
    ...(best?.spot ?? middle),
    isClear: hasRoom && !!best && best.cost < NEVER,
  };
};

/** close to each of its four sides, all along it */
const besideOf = (anchor: Rect, size: Size, middle: Point) => {
  const [ right, below ] = [ anchor.x + anchor.w, anchor.y + anchor.h ];

  return ALONG.flatMap((one) => [
    [ middle.x + one * STEP, below + AIR ] as const,
    [ middle.x + one * STEP, anchor.y - AIR - size.h ] as const,
    [ right + AIR, middle.y + one * STEP ] as const,
    [ anchor.x - AIR - size.w, middle.y + one * STEP ] as const,
  ]);
};

/** a rect round each piece of a line, with room for its heads and its grips */
export const piecesOf = (corners: readonly Point[]): Rect[] =>
  corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return {
      h: Math.abs(to.y - from.y),
      w: Math.abs(to.x - from.x),
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
    };
  });
/** what of it lies in the other; one with no width is a line and still something */
export const within = (one: Rect, room: Rect): Rect | undefined => {
  const [ x, y ] = [ Math.max(one.x, room.x), Math.max(one.y, room.y) ];
  const [ w, h ] = [
    Math.min(one.x + one.w, room.x + room.w) - x,
    Math.min(one.y + one.h, room.y + room.h) - y,
  ];

  return w >= 0 && h >= 0 ? { h, w, x, y } : undefined;
};

/** a part with the handles round it: round a tiny one they stand further off (`size-handles.tsx`) */
export const withHandles = ({ h, w, x, y }: Rect): Rect => {
  const [ wide, high ] = [ w, h ].map((one) => Math.max(one + 2 * HANDLES, TINY));

  return {
    h: high ?? h,
    w: wide ?? w,
    x: x + (w - (wide ?? w)) / 2,
    y: y + (h - (high ?? h)) / 2,
  };
};
const HANDLES = 13;
const TINY = 62;

const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));
/** how much of the one the other covers, with so much air round it */
export const overlap = (one: Rect, other: Rect, air: number) =>
  Math.max(
    0,
    Math.min(one.x + one.w, other.x + other.w + air) -
      Math.max(one.x, other.x - air),
  ) *
  Math.max(
    0,
    Math.min(one.y + one.h, other.y + other.h + air) -
      Math.max(one.y, other.y - air),
  );

/** px between two spots that are looked at, and how far they go */
const STEP = 16;
const REACH = 30;
const AIR = 6;
const NEVER = 100_000;
/** so many square px of another part under it weigh as much as one px further off */
const AREA = 20;
/** a line has no area to speak of, so one or more under it weigh as much as this many px further off; not counted, for a drawing has thousands and a pan asks at each frame */
const LINE = 200;
const ALONG = Array.from({ length: 2 * REACH + 1 }, (_, one) => one - REACH);
/** the nearest first, so the search ends early */
const STEPS = ALONG.flatMap((x, _, all) =>
  all.map((y) => [ x, y ] as const),
).toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other));

interface Around {
  /** what it stands beside */
  anchor: Rect;
  /** the room of the window it may take */
  free:   Rect;
  /** the arrows: stood on only where no room near it is free of them */
  lines?: readonly Rect[];
  /** nothing of these is covered */
  never:  readonly Rect[];
  others: readonly Rect[];
}
