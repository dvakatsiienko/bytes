import type { Point } from '@/canvas/place.ts';
import type { Rect, Size } from '@/geometry';

/**
 * Where the panel of the picked part stands: beside it, as near as there is room, all in screen px. It covers nothing of that part and no
 * mark as long as any spot in the window allows it, and other parts only where the room beside them is too small.
 */
export const panelSpot = (
  size: Size,
  { anchor, free, never, others }: Around,
): Point => {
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

  for (const [ across, down ] of STEPS) {
    // from below it round to its other sides, and further out
    const at = {
      x: clamp(middle.x + across * STEP, least.x, most.x),
      y: clamp(middle.y + down * STEP, least.y, most.y),
    };
    const rect = { ...at, ...size };
    const far =
      Math.hypot(at.x - middle.x, at.y - middle.y) + (down < 0 ? STEP / 2 : 0);
    if (best && far >= best.cost) continue;
    const cost =
      far +
      never.reduce(
        (sum, one) => sum + (overlap(rect, one, AIR) > 0 ? NEVER : 0),
        0,
      ) +
      others.reduce((sum, one) => sum + overlap(rect, one, 0) / AREA, 0);
    if (!best || cost < best.cost) best = { cost, spot: at };
  }

  return best?.spot ?? middle;
};

const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));
const overlap = (one: Rect, other: Rect, air: number) =>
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
/** the nearest first, so the search ends early */
const STEPS = Array.from({ length: 2 * REACH + 1 }, (_, one) => one - REACH)
  .flatMap((x, _, all) => all.map((y) => [ x, y ] as const))
  .toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other));

interface Around {
  /** what it stands beside */
  anchor: Rect;
  /** the room of the window it may take */
  free:   Rect;
  /** nothing of these is covered */
  never:  readonly Rect[];
  others: readonly Rect[];
}
