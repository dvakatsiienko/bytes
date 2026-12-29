import {
  EDGES,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
  readPlace,
} from '../wire/index.ts';
import type { BlueprintPart, Edge, EndPlace } from '../wire/index.ts';
import type { Point, Rect } from './arrows.ts';

/**
 * An end of an arrow with a place of its own: the very point on the part's outline, and the way between two such ends while nothing
 * else is asked. The search round the other parts is `routes.ts`'s; it takes the ports from here as they are.
 */

/** how round a part's corners are drawn (`parts.tsx`); a circle is round all over */
export const roundnessOf = (
  parts: ReadonlyMap<string, BlueprintPart>,
  id: string,
): Roundness => {
  const part = parts.get(id);
  const kind = kindOf(id);
  if (kind === 'circle') return 'ellipse';
  if (isLoose(id)) return 0;
  if (part && 'look' in part && part.look)
    return part.look === 'pill' ? Infinity : 18;
  if (kind === 'section') return isLevel(part) && !isOpen(parts, id) ? 14 : 22;

  return ROUND[ kind ];
};
/** in what is drawn a closed level holds nothing */
const isOpen = (parts: ReadonlyMap<string, BlueprintPart>, id: string) => {
  for (const part of parts.values())
    if (isPlaced(part) && part.in === id) return true;

  return false;
};
/** a part taken out of a drawing with nothing in it: an open level is a section then, so its corners stay */
export const partAlone = (
  parts: ReadonlyMap<string, BlueprintPart>,
  id: string,
): BlueprintPart | undefined => {
  const part = parts.get(id);

  return part && isLevel(part) && isOpen(parts, id)
    ? { ...part, level: undefined }
    : part;
};
const ROUND = { arrow: 0, screen: 8, box: 14, text: 0 } as const;
export type Roundness = number | 'ellipse';

/** the sides as the ways they look: right, down, left, up */
export const EDGE_WAYS = {
  bottom: 1,
  left:   2,
  right:  0,
  top:    3,
} as const satisfies Record<Edge, number>;

/** where the line from the part's middle to that point of its box meets the outline: on the straight of a side that very point */
export const outlineAt = (
  { h, w, x, y }: Rect,
  roundness: Roundness,
  { edge, share }: { edge: Edge; share: number },
): Point => {
  const [ a, b ] = [ w / 2, h / 2 ];
  const along = share / 50 - 1;
  const [ dx, dy ] =
    edge === 'top' || edge === 'bottom'
      ? [ along * a, edge === 'top' ? -b : b ]
      : [ edge === 'left' ? -a : a, along * b ];
  const part = partOfRay([ dx, dy ], [ a, b ], roundness);

  return { x: x + a + dx * part, y: y + b + dy * part };
};
/** how much of the way to the box's side lies in the part */
const partOfRay = (
  [ dx, dy ]: readonly [number, number],
  [ a, b ]: readonly [number, number],
  roundness: Roundness,
) => {
  if (roundness === 'ellipse') return 1 / Math.hypot(dx / a, dy / b);
  const r = Math.min(roundness, a, b);
  // from here on, on both axes, the corner is round
  const [ cx, cy ] = [ a - r, b - r ];
  const [ px, py ] = [ Math.abs(dx), Math.abs(dy) ];
  if (px <= cx || py <= cy) return 1;
  const [ square, half, rest ] = [
    px * px + py * py,
    px * cx + py * cy,
    cx * cx + cy * cy - r * r,
  ];

  return (half + Math.sqrt(Math.max(0, half * half - square * rest))) / square;
};

/** how far in from its box the outline lies there, for a line that comes to it square: across, at that height, or down */
export const depthAt = (
  { h, roundness, w, x, y }: PlacedEnd,
  at: number,
  isFlat: boolean,
) => {
  const [ long, deep, off ] = isFlat
    ? [ h / 2, w / 2, Math.abs(at - y - h / 2) ]
    : [ w / 2, h / 2, Math.abs(at - x - w / 2) ];
  if (roundness === 'ellipse')
    return deep * (1 - Math.sqrt(Math.max(0, 1 - (off / long) ** 2)));
  const r = Math.min(roundness, long, deep);
  const past = Math.max(0, off - long + r);

  return r - Math.sqrt(Math.max(0, r * r - past * past));
};

/** the place on the outline that is nearest to a point, and how far the outline itself is; `sticky`: one of the four middles and the true middle alone */
export const placeNear = (
  rect: Rect,
  roundness: Roundness,
  { x, y }: Point,
  isSticky = false,
): { at: Point; far: number; place: EndPlace } => {
  const farFrom = (at: Point) => Math.hypot(at.x - x, at.y - y);
  const middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  let best: ReturnType<typeof placeNear> = {
    at:    middle,
    far:   isSticky ? farFrom(middle) : Infinity,
    place: 'centre',
  };

  for (const edge of EDGES)
    for (const share of isSticky ? [ 50 ] : SHARES) {
      const at = outlineAt(rect, roundness, { edge, share });
      const far = farFrom(at);
      if (far < best.far) best = { at, far, place: `${ edge } ${ share }` };
    }
  const read = readPlace(best.place);
  if (isSticky || read.is === 'centre') return best;
  // a percent of a wide part is many px
  const beside = BETWEEN.map((by) =>
    farFrom(
      outlineAt(rect, roundness, {
        edge:  read.edge,
        share: Math.min(100, Math.max(0, read.share + by)),
      }),
    ),
  );

  return { ...best, far: Math.min(best.far, ...beside) };
};
const SHARES = Array.from({ length: 101 }, (_, share) => share);
const BETWEEN = Array.from({ length: 41 }, (_, step) => step / 20 - 1);

/** the point an end is given, if it is on a side */
export const givenPoint = (end: PlacedEnd): Point | undefined => {
  const place = end.place && readPlace(end.place);

  return place?.is === 'edge'
    ? outlineAt(end, end.roundness, place)
    : undefined;
};

/** the first and the last piece begin at the box for these ends: on a round corner the outline lies in it */
export const offBox = (
  corners: readonly Point[],
  { from, to }: { from: PlacedEnd; to: PlacedEnd },
): readonly Point[] => {
  const last = corners.length - 1;

  return corners.map((at, index) => {
    const end = index === 0 ? from : index === last ? to : undefined;
    const next = corners[ index === 0 ? 1 : index - 1 ];

    return end && next && !isInBox(next, end) ? sideOn(end, at, next) : at;
  });
};
/** it goes to a part in there, and leaves no box */
const isInBox = ({ x, y }: Point, box: Rect) =>
  x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
const sideOn = ({ h, w, x, y }: Rect, at: Point, next: Point): Point => {
  if (next.x === at.x)
    return {
      x: at.x,
      y: next.y > at.y ? Math.max(at.y, y + h) : Math.min(at.y, y),
    };

  return {
    x: next.x > at.x ? Math.max(at.x, x + w) : Math.min(at.x, x),
    y: at.y,
  };
};

/**
 * The plainest square way between two parts of which one has a place for its end: with few turns, then short, through neither of the
 * two. No other part is looked at, so it may be asked in every frame of a drag.
 */
export const plainWay = (
  portsAt: (
    stub: number,
  ) => readonly [readonly PlainPort[], readonly PlainPort[]],
  boxes: readonly Rect[],
  /** the ways the two ends looked a moment ago: at a border between two sides the end stays where it was */
  was?: readonly [number, number],
): Point[] => {
  let best: Way = { corners: [], cost: Infinity };

  for (const [ stub, off, near ] of STUBS) {
    const [ starts, goals ] = portsAt(stub);
    const pairs = starts
      .flatMap((from) =>
        goals.map((to) => ({
          from,
          least:
            Math.abs(from.out.x - to.out.x) +
            Math.abs(from.out.y - to.out.y) +
            near +
            from.cost +
            to.cost +
            (was && from.way !== was[ 0 ] ? STAYS : 0) +
            (was && to.way !== was[ 1 ] ? STAYS : 0),
          to,
        })),
      )
      .toSorted((one, other) => one.least - other.least);

    for (const { from, least, to } of pairs) {
      if (least >= best.cost) break;

      for (const middle of middlesOf(from, to, boxes)) {
        const corners = [ from.at, ...middle, to.at ];
        const cost = least + costOf(corners, middle, boxes, off, from, to);
        if (cost < best.cost) best = { corners, cost };
      }
    }
  }

  return best.corners;
};
/** how long it leaves its part straight, how near it comes to the two, and what that costs: less than the two turns that a short one saves where they stand close */
const STUBS = [
  [ 20, 8, 0 ],
  [ 10, 4, 60 ],
  [ 4, 1, 130 ],
] as const;
/** a side is left only for a way so much better: more than the two turns that one px can add */
const STAYS = 100;
const TURNS = 36;
/** a way through one of its own parts, or back over itself */
const LIES = 100_000;

/** the corners between the two ends, each square to the next */
function* middlesOf(
  from: PlainPort,
  to: PlainPort,
  boxes: readonly Rect[],
): Generator<readonly Point[]> {
  const [ a, b ] = [ from.out, to.out ];
  const isFacing = (from.way + 2) % 4 === to.way;
  if (isFacing && isAhead(from, to.at)) {
    yield [];
    const [ x, y ] = [ (from.at.x + to.at.x) / 2, (from.at.y + to.at.y) / 2 ];
    yield from.way % 2 === 0
      ? [
          { x, y: a.y },
          { x, y: b.y },
        ]
      : [
          { x: a.x, y },
          { x: b.x, y },
        ];
  }
  const xs = [ b.x, a.x, ...lanes(boxes.map(({ w, x }) => [ x, x + w ])) ];
  const ys = [ b.y, a.y, ...lanes(boxes.map(({ h, y }) => [ y, y + h ])) ];

  for (const x of xs) yield [ a, { x, y: a.y }, { x, y: b.y }, b ];

  for (const y of ys) yield [ a, { x: a.x, y }, { x: b.x, y }, b ];

  for (const x of xs)
    for (const y of ys) {
      yield [ a, { x, y: a.y }, { x, y }, { x: b.x, y }, b ];
      yield [ a, { x: a.x, y }, { x, y }, { x, y: b.y }, b ];
    }
}
/** the lines round both and between the two */
const lanes = (spans: readonly (readonly [number, number])[]) => {
  const [ one, other ] = spans;
  if (!one || !other)
    return spans.flatMap(([ start, end ]) => [ start - 20, end + 20 ]);
  const between = (Math.max(one[ 0 ], other[ 0 ]) + Math.min(one[ 1 ], other[ 1 ])) / 2;

  return [
    between,
    Math.min(one[ 0 ], other[ 0 ]) - 20,
    Math.max(one[ 1 ], other[ 1 ]) + 20,
  ];
};
const isAhead = ({ at, way }: PlainPort, { x, y }: Point) =>
  [ x > at.x, y > at.y, x < at.x, y < at.y ][ way ] === true;

/** what a way costs over the shortest there could be */
const costOf = (
  corners: readonly Point[],
  middle: readonly Point[],
  boxes: readonly Rect[],
  off: number,
  from: PlainPort,
  to: PlainPort,
) => {
  let [ cost, before ] = [ 0, undefined as number | undefined ];

  for (const [ index, next ] of corners.slice(1).entries()) {
    const at = corners[ index ] ?? next;
    const [ dx, dy ] = [ next.x - at.x, next.y - at.y ];
    if (dx === 0 && dy === 0) continue;
    if (dx !== 0 && dy !== 0) return Infinity;
    const way = dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3;
    cost += Math.abs(dx) + Math.abs(dy);
    if (before === undefined && way !== from.way) return Infinity;
    if (before !== undefined && way !== before)
      cost += (way + 2) % 4 === before ? LIES : TURNS;
    before = way;
    // the pieces on the two outlines touch their own parts
    const isEnd = index === 0 || index === corners.length - 2;
    if (
      boxes.some((box) =>
        isIn(
          at,
          next,
          box,
          isEnd || middle.length < 4 ? 0 : off,
          isEnd,
          from,
          to,
        ),
      )
    )
      cost += LIES;
  }
  if (before === undefined || (before + 2) % 4 !== to.way) return Infinity;

  return (
    cost - Math.abs(from.out.x - to.out.x) - Math.abs(from.out.y - to.out.y)
  );
};
/** the piece runs in the box; one that ends on its outline begins where the box does */
const isIn = (
  a: Point,
  b: Point,
  box: Rect,
  off: number,
  isEnd: boolean,
  from: PlainPort,
  to: PlainPort,
) => {
  const [ one, other ] = isEnd
    ? [ a === from.at ? from.edge : a, b === to.at ? to.edge : b ]
    : [ a, b ];

  return (
    Math.min(one.x, other.x) < box.x + box.w + off &&
    Math.max(one.x, other.x) > box.x - off &&
    Math.min(one.y, other.y) < box.y + box.h + off &&
    Math.max(one.y, other.y) > box.y - off
  );
};

interface Way {
  corners: Point[];
  cost:    number;
}

export interface PlacedEnd extends Rect {
  place?:    EndPlace | undefined;
  roundness: Roundness;
}

/** where an arrow may leave a part, and the side of the box it goes through there */
export interface PlainPort {
  at:   Point;
  cost: number;
  edge: Point;
  out:  Point;
  way:  number;
}
