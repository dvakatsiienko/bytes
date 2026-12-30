import {
  canTake,
  landingOf,
  landingRound,
  onGrid,
  resizeTo,
  roomFor,
  sizeFor,
} from '../../layout/index.ts';
import type { Hold } from '../../layout/index.ts';
import {
  isLevel,
  isPlaced,
  kindOf,
  letterOf,
  tilesIn,
} from '../../wire/index.ts';
import type { Placed } from '../../wire/index.ts';
import { GRID, NONE, sectionAt } from '@/blueprint/hand.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import type { ArrowTool, Tool } from '@/keys';

/** those that draw a part with a place and a size */
export type ShapeTool = Exclude<Tool, ArrowTool>;

/**
 * The shape he draws: where it is seen, and the place and the size it has in the file once he lets go. It belongs to the section
 * he began in. A press alone makes one as large as the layout would.
 */
export const shapeIn = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { from, id, isEven, section, to }: Pen,
): Shape | undefined => {
  const over =
    section === undefined
      ? sectionAt(drawn, NONE, from)
      : (section ?? undefined);
  if (over !== undefined && isLevel(file.get(over)) && !open.has(over))
    return { closed: over };
  const around = over === undefined ? DESK : drawn.rects.get(over);
  if (!around) return undefined;
  const isSection = kindOf(id) === 'section';
  // the top view may be drawn larger than the file has it, but for a section
  const times = isSection || over !== undefined ? 1 : drawn.seen.times;
  const spans = ([ 'x', 'y' ] as const).map((axis, index) => {
    const start = Math.round(from[ axis ] - around[ axis ]);
    const end = to ? Math.round(to[ axis ] - around[ axis ]) : start;

    return {
      isBack: end < start,
      long:   to
        ? Math.max(Math.abs(end - start), LEAST)
        : Math.ceil((usualOf(id)[ index ] as number) * times),
      start,
    };
  });
  const longest = Math.max(...spans.map(({ long }) => long));
  const [ x, y ] = spans.map(({ isBack, long: own, start }) => {
    const long = isEven && to ? longest : own;

    return { at: isBack ? start - long : start, long };
  }) as [Span, Span];
  const wanted = {
    at:      [ x.at, y.at ] as Pair,
    id,
    section: over,
    size:    [ x.long, y.long ] as Pair,
  };
  const takes = isSection
    ? partsWithin(
        drawn,
        file,
        { h: y.long, w: x.long, x: around.x + x.at, y: around.y + y.at },
        over,
      )
    : [];
  const landing =
    takes.length > 0
      ? landingRound(file, open, { ...wanted, takes }, drawn.seen)
      : landingOf(file, open, wanted, drawn.seen);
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
    isUsual: to === undefined,
    into:    over === undefined ? undefined : around,
    landing: seenAt(landing.seen.at, landing.seen.size),
    rect:    seenAt([ x.at, y.at ], [ x.long, y.long ]),
    // beside an open level it is seen larger than the file has it
    size:    (takes.length > 0 ? wanted.size : landing.size).map((side) =>
      Math.max(LEAST, Math.ceil(side)),
    ) as Pair,
    fileSize: landing.size,
    takes,
  };
};
/** the parts that he sees whole in a rect, and that a section there in `into` would take */
export const partsWithin = (
  { rects, sheetOf }: Pick<Drawn, 'rects' | 'sheetOf'>,
  file: Parts,
  { h, w, x, y }: Rect,
  into: string | undefined,
) => {
  const sheet = into === undefined ? 0 : sheetOf(into);

  return [ ...rects ].flatMap(([ id, rect ]) => {
    const part = file.get(id);

    // what an open level covers there is none of it
    return sheetOf(id) === sheet &&
      rect.x >= x &&
      rect.y >= y &&
      rect.x + rect.w <= x + w &&
      rect.y + rect.h <= y + h &&
      isPlaced(part) &&
      canTake(file, into, id, part)
      ? [ id ]
      : [];
  });
};
const DESK: Rect = { h: 0, w: 0, x: 0, y: 0 };
/** the file has no smaller one */
const LEAST = 4;

/** where one drawn without a mouse begins: in the section he is at, if it has room, else in the middle of what he sees, or as near to it as nothing is covered */
export const freeSpot = (
  { near: { level, rects }, parts, seen }: Drawn,
  id: string,
  sight: Rect,
  lit?: string,
): Point => {
  const tiles = tilesIn(parts);
  const own = usualOf(id);
  // out of every section it is seen as large as the rest there
  const wide =
    kindOf(id) === 'section'
      ? own
      : (own.map((side) => onGrid(side * seen.times)) as Pair);
  const middleIn = (area: Rect, [ w, h ]: Pair) => ({
    x: area.x + (area.w - w) / 2,
    y: area.y + (area.h - h) / 2,
  });
  const all = [ ...rects ];
  const isFree = ({ x, y }: Point, [ w, h ]: Pair) =>
    all.every(([ one, rect ]) => {
      const isBeside =
        x >= rect.x + rect.w + AIR ||
        x + w + AIR <= rect.x ||
        y >= rect.y + rect.h + AIR ||
        y + h + AIR <= rect.y;
      const isInside =
        kindOf(one) === 'section' &&
        !tiles.has(one) &&
        x >= rect.x &&
        x + w <= rect.x + rect.w &&
        y >= rect.y &&
        y + h <= rect.y + rect.h;

      return isBeside || isInside;
    });
  const spotIn = (area: Rect, size: Pair) => {
    const [ w, h ] = size;
    const middle = middleIn(area, size);
    const [ across, down ] = [ area.w - w, area.h - h ].map((room) =>
      Math.max(0, Math.floor(room / 2 / STEP)),
    ) as Pair;

    const spots = ringsRound(across, down).map(([ x, y ]) => ({
      x: middle.x + x * STEP,
      y: middle.y + y * STEP,
    }));

    return spots.find((spot) => isFree(spot, size));
  };
  const part = lit === undefined ? undefined : parts.get(lit);
  const section =
    lit !== undefined && kindOf(lit) === 'section'
      ? lit
      : isPlaced(part)
        ? part.in
        : level;
  const around =
    section === undefined || tiles.has(section)
      ? undefined
      : rects.get(section);
  const room = around && {
    h: around.h - TITLE - AIR,
    w: around.w - 2 * AIR,
    x: around.x + AIR,
    y: around.y + TITLE,
  };

  return (
    (room && room.w >= own[ 0 ] && room.h >= own[ 1 ]
      ? spotIn(room, own)
      : undefined) ??
    // beside an open level it would lie under it, and that one grows with what it holds
    (level !== undefined && around
      ? { x: around.x + 2 * AIR, y: around.y + around.h - AIR }
      : undefined) ??
    spotIn(sight, wide) ??
    middleIn(sight, wide)
  );
};
/** the steps from the middle outward, ring by ring; past so many he would not call it the middle, and a page would wait for it */
const ringsRound = (across: number, down: number) => {
  const steps: Pair[] = [[ 0, 0 ]];

  for (
    let ring = 1;
    ring <= Math.min(MOST_RINGS, Math.max(across, down));
    ring += 1
  ) {
    const round: Pair[] = [];

    for (let one = -ring; one <= ring; one += 1)
      round.push([ one, -ring ], [ one, ring ], [ -ring, one ], [ ring, one ]);
    steps.push(
      ...round
        .filter(([ x, y ]) => Math.abs(x) <= across && Math.abs(y) <= down)
        .toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other)),
    );
  }

  return steps;
};
const MOST_RINGS = 32;
const AIR = 4 * GRID;
/** over the first part in a section */
const TITLE = 10 * GRID;
const STEP = 8 * GRID;

/** with no words in it yet */
const usualOf = (id: string): Pair => sizeOfNew(kindOf(id) as ShapeTool, '');
/** how large a new part is: as he drew it, or larger where its words need it */
export const sizeOfNew = (
  kind: ShapeTool,
  text: string,
  drawn?: Pair,
): Pair => {
  // a text is as high as its line, words or none
  if (drawn && text === '' && kind !== 'text') return drawn;
  if (!drawn && kind === 'section') return roomFor({ text });
  if (!drawn && kind !== 'section') {
    const sized = sizeFor(kind, { text });
    if ('size' in sized) return sized.size;
  }
  const id = `${ letterOf(kind) }1`;
  const part: Placed = { at: [ 0, 0 ], size: [ LARGE, LARGE ], text };
  const size: Pair = drawn ?? [ WIDE, GRID ];

  return (
    resizeTo(new Map([[ id, part ]]), id, {
      // the lines of a text follow its width
      side: kind === 'text' ? 'e' : 'se',
      size,
    })?.size ?? size
  );
};
/** of one with more words than the layout has a size for */
const WIDE = 480;
const LARGE = 4000;

/** what he does, and all that is kept of it: the rest follows from the drawing */
export interface Pen {
  /** where he pressed, on the canvas */
  from:     Point;
  /** the one it will have */
  id:       string;
  /** ⇧ is down: a square, or a true circle */
  isEven?:  boolean | undefined;
  /** the section he began in, null for none; unsaid it is the one under `from` */
  section?: string | null | undefined;
  /** where his mouse is by now; none while it only shook */
  to?:      Point | undefined;
}
export type Shape =
  /** a closed level takes nothing */
  | { closed: string }
  | {
      /** its place in the file, from the corner of `in` */
      at:       Pair;
      closed?:  undefined;
      /** as the file has it: a section round an open level is smaller there than he sees it */
      fileSize: Pair;
      hold:     Hold;
      in:       string | undefined;
      /** that section, where he sees it */
      into:     Rect | undefined;
      /** a press alone: it is as large as its words */
      isUsual:  boolean;
      /** where he will see it once it is there, and where he sees it now */
      landing:  Rect;
      rect:     Rect;
      size:     Pair;
      /** the parts he drew it round, which go into it */
      takes:    readonly string[];
    };
export type NewShape = Extract<Shape, { at: unknown }> & {
  kind: ShapeTool;
};

type Pair = [number, number];

interface Span {
  at:   number;
  long: number;
}
