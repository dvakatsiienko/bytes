import {
  landingOf,
  onGrid,
  resizeTo,
  roomFor,
  sizeFor,
} from '../../layout/index.ts';
import type { Hold } from '../../layout/index.ts';
import { isLevel, kindOf } from '../../wire/index.ts';
import type { Placed } from '../../wire/index.ts';
import { GRID, nearGrid, sectionAt } from '@/canvas/hand.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';
import type { Tool } from '@/keys';

/**
 * The shape he draws: where it is seen, and the place and the size it has in the file once he lets go. It belongs to the section
 * he began in. A press alone makes one as large as the layout would.
 */
export const shapeIn = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { from, id, to }: Pen,
): Shape | undefined => {
  const over = sectionAt(drawn, '', from);
  if (over !== undefined && isLevel(file.get(over)) && !open.has(over))
    return { closed: over };
  const around = over === undefined ? DESK : drawn.rects.get(over);
  if (!around) return undefined;
  const isSection = kindOf(id) === 'section';
  // the top view may be drawn larger than the file has it, but for a section
  const times = isSection || over !== undefined ? 1 : drawn.seen.times;
  const own = to ? leastOf(id) : usualOf(id);
  const [ x, y ] = ([ 'x', 'y' ] as const).map((axis, index) => {
    const start = nearGrid(from[ axis ] - around[ axis ]);
    const end = to ? nearGrid(to[ axis ] - around[ axis ]) : start;
    const long = Math.max(
      Math.abs(end - start),
      onGrid((own[ index ] as number) * times),
    );

    return { at: end < start ? start - long : start, long };
  }) as [Span, Span];
  const landing = landingOf(
    file,
    open,
    { at: [ x.at, y.at ], id, section: over, size: [ x.long, y.long ] },
    drawn.seen,
  );
  const seenAt = ([ left, top ]: Pair, [ w, h ]: Pair): Rect => ({
    h,
    w,
    x: around.x + left,
    y: around.y + top,
  });

  return {
    at:      landing.at,
    hold:    landing.hold,
    in:      over,
    into:    over === undefined ? undefined : around,
    landing: seenAt(landing.seen.at, landing.seen.size),
    rect:    seenAt([ x.at, y.at ], [ x.long, y.long ]),
    size:    landing.size,
  };
};
const DESK: Rect = { h: 0, w: 0, x: 0, y: 0 };

/** where one drawn without a mouse begins: in the middle of what he sees, or as near to it as nothing is covered */
export const freeSpot = ({ rects }: Drawn, id: string, sight: Rect): Point => {
  const [ w, h ] = usualOf(id);
  const middle = {
    x: sight.x + (sight.w - w) / 2,
    y: sight.y + (sight.h - h) / 2,
  };
  const isFree = ({ x, y }: Point) =>
    [ ...rects ].every(([ one, rect ]) => {
      const isBeside =
        x >= rect.x + rect.w + AIR ||
        x + w + AIR <= rect.x ||
        y >= rect.y + rect.h + AIR ||
        y + h + AIR <= rect.y;
      const isInside =
        kindOf(one) === 'section' &&
        x >= rect.x &&
        x + w <= rect.x + rect.w &&
        y >= rect.y &&
        y + h <= rect.y + rect.h;

      return isBeside || isInside;
    });
  const [ across, down ] = [ sight.w - w, sight.h - h ].map((room) =>
    Math.max(0, Math.floor(room / 2 / STEP)),
  ) as Pair;
  const spots = range(across)
    .flatMap((x) =>
      range(down).map((y) => ({
        x: middle.x + x * STEP,
        y: middle.y + y * STEP,
      })),
    )
    .toSorted((one, other) => farFrom(middle, one) - farFrom(middle, other));

  return spots.find(isFree) ?? middle;
};
const range = (far: number) =>
  Array.from({ length: 2 * far + 1 }, (_, index) => index - far);
const farFrom = (one: Point, other: Point) =>
  Math.hypot(one.x - other.x, one.y - other.y);
const AIR = 4 * GRID;
const STEP = 8 * GRID;

/** with no words in it yet */
const usualOf = (id: string): Pair => {
  const kind = kindOf(id);
  if (kind === 'section') return roomFor('');
  const sized = sizeFor(kind === 'circle' ? kind : 'box', { text: '' });

  return 'size' in sized ? sized.size : [ GRID, GRID ];
};
/** the same least a side of it stops at later */
const leastOf = (id: string): Pair => {
  const part: Placed = { at: [ 0, 0 ], size: [ LARGE, LARGE ], text: '' };

  return (
    resizeTo(new Map([[ id, part ]]), id, { side: 'se', size: [ 0, 0 ] })?.size ?? [
      GRID,
      GRID,
    ]
  );
};
const LARGE = 4000;

/** what he does, and all that is kept of it: the rest follows from the drawing */
export interface Pen {
  /** where he pressed, on the canvas */
  from: Point;
  /** the one it will have */
  id:   string;
  /** where his mouse is by now; none while it only shook */
  to?:  Point | undefined;
}
export type Shape =
  /** a closed level takes nothing */
  | { closed: string }
  | {
      /** its place in the file, from the corner of `in` */
      at:      Pair;
      closed?: undefined;
      hold:    Hold;
      in:      string | undefined;
      /** that section, where he sees it */
      into:    Rect | undefined;
      /** where he will see it once it is there, and where he sees it now */
      landing: Rect;
      rect:    Rect;
      size:    Pair;
    };
export type NewShape = Extract<Shape, { at: unknown }> & { kind: Tool };

type Pair = [number, number];

interface Span {
  at:   number;
  long: number;
}
