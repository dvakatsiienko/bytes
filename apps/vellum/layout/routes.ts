// the arrows' way, by ends that face each other first and by a search round what stands between where that fails
import {
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
  readPlace,
} from '../wire/index.ts';
import type { Arrow, BlueprintPart } from '../wire/index.ts';
import {
  depthAt,
  EDGE_WAYS,
  givenPoint,
  offBox,
  partAlone,
  plainWay,
  roundnessOf,
} from './arrow-places.ts';
import type { PlacedEnd, PlainPort } from './arrow-places.ts';
import {
  CORNER,
  cornersOf,
  endRect,
  endsOf,
  GAP,
  isRound,
  rectsOf,
  spreadsOf,
} from './arrows.ts';
import type { Point, Rect } from './arrows.ts';
import { floorsIn } from './grounds.ts';
import { lettersOf, sidePad, TEXT_PAD, titleWide } from './part-size.ts';
import type { Titled } from './part-size.ts';
import { linesOf } from './words-width.ts';

/**
 * How every arrow of a drawing runs and where its words stand: the page draws just this, and the command judges it. It is
 * worked out anew each time from the parts alone and stands in no file, so nothing in it can be stale.
 *
 * An arrow goes round every part it does not join. Two share a stretch only as a fork, from one part or to one part.
 */
export const routesOf = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect> = rectsOf(parts),
  /** no arrow goes round anything: while a part is dragged, for ten searches take longer than a frame */
  isDirect = false,
  /** how they ran a moment ago, for an end that may take any side */
  was: ReadonlyMap<string, Route> = new Map(),
): ReadonlyMap<string, Route> => {
  const desk = layDesk(parts, rects);
  const spreads = spreadsOf(parts);
  /** as many as join the two parts, for one that is not alone there */
  const countOf = (arrow: Arrow) =>
    [ ...parts.values() ].filter((one) => isArrow(one) && isPair(one, arrow))
      .length;
  const arrows = [ ...parts ].flatMap(([ id, arrow ]): Asked[] => {
    if (!isArrow(arrow)) return [];
    const from = endRect(rects, arrow.from);
    const to = endRect(rects, arrow.to);
    if (!from || !to) return [];
    const [ a, b ] = [
      {
        ...from,
        isRound:   isRound(parts, arrow.from),
        place:     arrow.fromAt,
        roundness: roundnessOf(parts, arrow.from),
      },
      {
        ...to,
        isRound:   isRound(parts, arrow.to),
        place:     arrow.toAt,
        roundness: roundnessOf(parts, arrow.to),
      },
    ] as const;

    const plain = tidied(
      a.place || b.place
        ? plainBetween(a, b, was.get(id))
        : cornersOf(endsOf(a, b, spreads.get(id) ?? 0)),
    );

    return [
      {
        arrow,
        direct: levelled(plain, a, b, {
          count:  spreads.get(id) ? countOf(arrow) : 1,
          spread: spreads.get(id) ?? 0,
        }),
        from: a,
        id,
        plain,
        to:   b,
      },
    ];
  });
  const steps = arrows.filter(
    ({ direct, id, plain }) => direct !== plain && spreads.get(id) !== 0,
  );
  // two a hand put across each other would come to lie on one line: these keep their step
  const isOnOther = ({ arrow, direct, id }: Asked) =>
    arrows.some(
      (one) =>
        one.id !== id &&
        isPair(one.arrow, arrow) &&
        linesIn(one.direct).some((line) =>
          linesIn(direct).some((own) => isAlong(line, own)),
        ),
    );

  for (const one of steps.filter(isOnOther)) one.direct = one.plain;

  const routes = new Map<string, Route>();
  const take = (asked: Asked) => {
    let route: Route | undefined;

    // the first way whose words have room beside it, else the best one
    for (const corners of isDirect ? [ asked.direct ] : waysOf(desk, asked)) {
      const words = asked.arrow.text
        ? wordsBeside(desk, asked, corners)
        : undefined;
      const next = { corners, ...(words ? { words } : {}) };
      route ??= next;
      if (words?.isFree === false) continue;
      // between places that were given it takes no more turns than it needs, for its words neither
      if (
        (asked.from.place ?? asked.to.place) &&
        corners.length > route.corners.length + 1
      )
        continue;
      route = {
        ...next,
        ...(corners.length > route.corners.length + 2 ? { isLoop: true } : {}),
      };
      break;
    }
    if (!route) return;

    for (const line of linesIn(route.corners))
      desk.lines.add({ ...line, arrow: asked.arrow });
    if (route.words) desk.words.add(route.words);
    routes.set(asked.id, route);
  };

  // an end that was put in its place can't make room for another arrow, so the others go round these
  for (const asked of arrows)
    if (asked.from.place ?? asked.to.place) take(asked);

  // then the straight ones: no other arrow bends them. one that had a step waits its turn, so the others stay as they were
  for (const asked of arrows)
    if (
      !routes.has(asked.id) &&
      asked.plain.length === 2 &&
      isClear(desk, asked, asked.direct)
    )
      take(asked);

  for (const asked of arrows) if (!routes.has(asked.id)) take(asked);

  return routes;
};

/**
 * The same after a change of the drawing, with no search where nothing it goes round or stands beside is another. While he
 * drags a part (`isInHand`) no frame may wait for a search: an arrow that changed, or whose end did, takes the direct way.
 */
export const routesAfter = (
  was: Laid,
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  isInHand: boolean,
): ReadonlyMap<string, Route> => {
  const changed = new Set(
    [ ...parts.keys() ].filter(
      (id) =>
        signOf(id, was.parts.get(id), was.rects) !==
        signOf(id, parts.get(id), rects),
    ),
  );
  if (changed.size === 0 && parts.size === was.parts.size) return was.routes;
  if (!isInHand) return routesOf(parts, rects);
  const few = new Map<string, BlueprintPart>();
  const ends = new Map<string, Rect>();

  for (const [ id, part ] of parts) {
    if (!isArrow(part)) continue;
    const joined = [ part.from, part.to ];
    if (![ id, ...joined ].some((one) => changed.has(one))) continue;
    few.set(id, part);

    for (const end of joined) {
      if (few.has(end)) continue;
      const [ its, rect ] = [ partAlone(parts, end), endRect(rects, end) ];
      if (rect) ends.set(end, rect);
      if (its) few.set(end, its);
    }
  }
  const direct = routesOf(few, ends, true, was.routes);

  return new Map(
    [ ...parts.keys() ].flatMap((id) => {
      const route = few.has(id) ? direct.get(id) : was.routes.get(id);

      return route ? [ [ id, route ] as const ] : [];
    }),
  );
};
/** all of a part that a way depends on */
const signOf = (
  id: string,
  part: BlueprintPart | undefined,
  rects: ReadonlyMap<string, Rect>,
) => {
  if (!part) return '';
  if (isArrow(part))
    return JSON.stringify([
      part.from,
      part.fromAt,
      part.to,
      part.toAt,
      part.line,
      part.text,
      // a spot goes where its section goes
      ...[ part.from, part.to ].filter(isLoose).map((end) => endRect(rects, end)),
    ]);
  const { h, w, x, y } = rects.get(id) ?? { h: 0, w: 0, x: 0, y: 0 };

  return JSON.stringify([
    x,
    y,
    w,
    h,
    'look' in part && part.look,
    // one others stand on has a title in the arrows' way, and any may be one
    kindOf(id) === 'section' && isLevel(part),
    'letters' in part && part.letters,
    part.text,
  ]);
};

/** the way between two ends of which a hand or an agent placed one, with nothing else on the desk */
const plainBetween = (from: End, to: End, was: Route | undefined) => {
  const ends = was && [
    wayOf(was.corners[ 0 ], was.corners[ 1 ]),
    wayOf(was.corners.at(-1), was.corners.at(-2)),
  ];

  return plainWay(
    (stub) => [ portsOf(from, to, stub), portsOf(to, from, stub) ],
    [ from, to ].filter((end) => !holds(end, from, to)),
    ends && [ ends[ 0 ] ?? 0, ends[ 1 ] ?? 0 ],
  );
};
/**
 * Between two parts that are almost level, or almost under one another, a line with a small step in its middle reads as a slip: it runs
 * straight there. Both ends give way for it, one with a place of its own too, but neither goes to a corner of its part.
 */
const levelled = (
  way: Point[],
  from: End,
  to: End,
  { count, spread }: { count: number; spread: number },
): Point[] => {
  const [ start, a, b, end ] = way;
  if (way.length !== 4 || !start || !a || !b || !end) return way;
  if (isWithin(from, to) || isWithin(to, from)) return way;
  // an end in the true middle is on no side
  if (from.place === 'centre' || to.place === 'centre') return way;
  const isFlat = start.y === a.y;
  const [ one, other ] = isFlat ? [ start.y, end.y ] : [ start.x, end.x ];
  // it comes back on the side it left
  if (wayOf(start, a) !== wayOf(b, end)) return way;
  if (Math.abs(other - one) > KINK) return way;
  const spans = [ from, to ].map((part) => {
    const [ first, long ] = isFlat ? [ part.y, part.h ] : [ part.x, part.w ];
    const reach = Math.max(long / 6, part.isRound ? 0 : long / 2 - CORNER);

    return [ first + long / 2 - reach, first + long / 2 + reach ] as const;
  });
  const least = Math.max(...spans.map(([ low ]) => low));
  const most = Math.min(...spans.map(([ , high ]) => high));
  if (least > most) return way;
  const spot = () => {
    if (count > 1 && !from.place && !to.place) {
      // where the room is small those of one pair stand nearer to each other, and never on one line
      const apart = Math.min(GAP, (most - least) / (count - 1));
      const half = (apart * (count - 1)) / 2;
      const [ a = 0, b = 0 ] = spans.map(([ low, high ]) => (low + high) / 2);
      const middle = Math.min(most - half, Math.max(least + half, (a + b) / 2));

      return apart < NEAREST ? undefined : middle + spread * apart;
    }
    // the one that was put there stays, if one was
    const wanted =
      from.place && !to.place
        ? one
        : to.place && !from.place
          ? other
          : (one + other) / 2;
    const near = Math.min(most, Math.max(least, wanted));

    // two that join the same parts would come to lie on each other
    return count > 1 && near !== wanted ? undefined : near;
  };
  const at = spot();
  if (at === undefined) return way;
  const onPart = (part: End, next: Point): Point => {
    const depth = depthAt(part, at, isFlat);
    const [ x, y ] = [ part.x + depth, part.y + depth ];

    return isFlat
      ? { x: next.x > part.x ? x + part.w - 2 * depth : x, y: at }
      : { x: at, y: next.y > part.y ? y + part.h - 2 * depth : y };
  };

  return [ onPart(from, end), onPart(to, start) ];
};
/** a longer step is a turn, and stays one */
const KINK = 24;
/** two lines nearer than that read as one */
const NEAREST = 8;

/** right, down, left or up */
const wayOf = (at: Point | undefined, next: Point | undefined) => {
  if (!at || !next) return undefined;
  if (at.y === next.y) return next.x > at.x ? 0 : 2;

  return next.y > at.y ? 1 : 3;
};

/** the ways an arrow may take, the best first; the later ones are for words that find no room beside it */
function* waysOf(desk: Desk, asked: Asked): Generator<Point[]> {
  if (isClear(desk, asked, asked.direct)) yield asked.direct;
  yield findWay(desk, asked, TRIES) ?? asked.direct;

  for (const from of SIDES)
    for (const to of SIDES) {
      const way = findWay(desk, asked, NEARBY, [ from, to ]);
      if (way) yield way;
    }
}
const SIDES = [ 0, 1, 2, 3 ];

/** all that is on the desk before the arrows, near things found fast */
const layDesk = (parts: Parts, rects: ReadonlyMap<string, Rect>): Desk => {
  const solids = shelf<Solid>();
  const edges = shelf<Line>();
  const sections = shelf<Solid>();

  const { isFloor } = floorsIn(parts, rects);

  for (const [ id, rect ] of rects) {
    if (!isFloor(id)) {
      solids.add({ ...rect, id });
      continue;
    }
    sections.add({ ...rect, id });

    for (const edge of edgesOf(rect)) edges.add(edge);
    const part = parts.get(id);
    if (isPlaced(part) && part.text !== '' && kindOf(id) !== 'circle')
      solids.add({ ...titleOf(rect, part), id: `${ id } title` });
  }

  return {
    edges,
    lines: shelf<Line>(),
    sections,
    solids,
    words: shelf<Rect>(),
  };
};

export const edgesOf = ({ h, w, x, y }: Rect): Rect[] => [
  { h: 0, w, x, y },
  { h: 0, w, x, y: y + h },
  { h, w: 0, x, y },
  { h, w: 0, x: x + w, y },
];

/** where a section's title stands, as the page draws it */
export const titleOf = ({ w, x, y }: Rect, part: Titled): Rect => {
  const pad = sidePad(w);

  return {
    h: lettersOf(part).line,
    w: Math.min(titleWide(part), w - 2 * pad),
    x: x + pad,
    y: y + TEXT_PAD,
  };
};

/** the way as it is meets nothing it should go round */
const isClear = (desk: Desk, asked: Asked, corners: readonly Point[]) => {
  // from a place on a section to a part right behind it there is no room but along its edge
  const own =
    asked.from.place || asked.to.place
      ? [ asked.from, asked.to ].flatMap(edgesOf)
      : [];

  return linesIn(offBox(corners, asked)).every((line) => {
    const { from, id: _, to } = asked;

    return (
      desk.solids
        .near(line, NEAR)
        .every((solid) => isJoined(solid, asked) || !isOn(line, solid, NEAR)) &&
      [ from, to ].every((end) => holds(end, from, to) || !isOn(line, end, 0)) &&
      desk.words
        .near(line, WORDS_CLEAR)
        .every((words) => !isOn(line, words, WORDS_CLEAR)) &&
      desk.edges
        .near(line, OFF_EDGE)
        .every(
          (edge) =>
            !isAlong(line, edge, OFF_EDGE) ||
            (own.some((one) => isSame(one, edge)) && !isAlong(line, edge)),
        ) &&
      desk.lines
        .near(line, APART)
        .every((other) => isFork(other, asked.arrow) || !isAlong(line, other))
    );
  });
};
const isSame = (one: Rect, other: Rect) =>
  one.x === other.x &&
  one.y === other.y &&
  one.w === other.w &&
  one.h === other.h;

/** a part the arrow ends on, or one that lies under an end that goes nowhere yet */
const isJoined = (
  { id, ...rect }: Solid,
  { arrow, from, to }: Pick<Asked, 'arrow' | 'from' | 'to'>,
) =>
  (
    [
      [ arrow.from, from ],
      [ arrow.to, to ],
    ] as const
  ).some(([ end, its ]) => id === end || (isLoose(end) && isWithin(its, rect)));

/** one of the two ends lies in the other, so the arrow runs inside it */
const holds = (end: Rect, from: Rect, to: Rect) => {
  const other = end === from ? to : from;

  return isWithin(other, end);
};
const isWithin = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

/** they join the same two parts, whichever way */
const isPair = (one: Arrow, other: Arrow) =>
  [ one.from, one.to ].every((end) => end === other.from || end === other.to);
/** two arrows that leave one part, or come to one; the two of one pair are no fork, and a dashed line shows on no plain one */
const isFork = ({ arrow }: Line, other: Arrow) =>
  arrow !== undefined && areFork(arrow, other);
export const areFork = (one: Arrow, other: Arrow) =>
  (one.from === other.from) !== (one.to === other.to) &&
  one.line === other.line;

/** both were given a place on one side of a part, or one of them its centre: no layout can keep them apart there */
export const isOneSide = (one: Arrow, other: Arrow) =>
  givenOf(one).some(([ part, side ]) =>
    givenOf(other).some(
      ([ its, at ]) =>
        its === part && (at === side || at === 'centre' || side === 'centre'),
    ),
  );
const givenOf = ({ from, fromAt, to, toAt }: Arrow) =>
  [
    [ from, fromAt ],
    [ to, toAt ],
  ].flatMap(([ part, place ]) => (place ? [[ part, place.split(' ')[ 0 ] ]] : []));

/** the shortest way with few turns, over the lines that run beside parts; none when the ends are walled in */
const findWay = (
  desk: Desk,
  asked: Asked,
  tries: typeof TRIES,
  sides?: readonly [number, number],
): Point[] | undefined => {
  const { from, to } = asked;
  const both = around([ from, to ], 0);
  let folded: Point[] | undefined;

  for (const [ reach, stub, wordsOff ] of tries) {
    const way = searchIn(
      desk,
      asked,
      around([ both ], reach),
      stub,
      wordsOff,
      sides,
    );
    // two ends nearer than their straight pieces are long: shorter ones have room
    if (way && isFolded(way)) folded ??= way;
    else if (way) return withoutJogs(desk, asked, way);
  }

  return folded;
};
/** a small step right at an end reads as a slip: the arrow leaves or comes a little further along that side instead */
const withoutJogs = (desk: Desk, asked: Asked, found: Point[]) => {
  let way = found;

  for (const end of [ asked.from, asked.to ]) {
    const [ at, a, b, next, ...rest ] =
      end === asked.from ? way : way.toReversed();
    if (!at || !a || !b || !next || end.isRound || end.place) continue;
    const isUp = at.x === a.x;
    const [ jog, long, off ] = isUp
      ? [ b.x - a.x, end.w, b.x - end.x - end.w / 2 ]
      : [ b.y - a.y, end.h, b.y - end.y - end.h / 2 ];
    // a longer one is a turn, and past the side's straight part no arrow ends
    if (Math.abs(jog) > JOG || Math.abs(off) > long / 2 - CORNER) continue;
    const moved = isUp ? { x: b.x, y: at.y } : { x: at.x, y: b.y };
    const straight = tidied([ moved, next, ...rest ]);
    const turned = end === asked.from ? straight : straight.toReversed();
    if (isClear(desk, asked, turned)) way = turned;
  }

  return way;
};
const JOG = 16;
/** it goes back beside itself */
const isFolded = (way: readonly Point[]) =>
  way.slice(3).some((d, index) => {
    const [ a, b, c ] = way.slice(index) as [Point, Point, Point];
    const [ out, back ] = [ b.x - a.x + (b.y - a.y), d.x - c.x + (d.y - c.y) ];
    const apart = Math.abs(c.x - b.x) + Math.abs(c.y - b.y);
    // the pieces before and after a turn lie the same way
    const isBack = (a.x === b.x) === (c.x === d.x) && out * back < 0;

    return isBack && apart < FOLD;
  });
const FOLD = 12;
/** a line this near to the words of another arrow touches them */
const WORDS_OFF = 3;
/** and nearer than this they read as its own */
const WORDS_CLEAR = 10;
/** how far round the two ends, how long an arrow leaves its part straight, and how far it stays off the words of others; with none it may lie on them and on other arrows, when all else fails */
const TRIES: readonly (readonly [
  reach: number,
  stub: number,
  wordsOff: number | undefined,
])[] = [
  [ 160, 20, WORDS_CLEAR ],
  [ 600, 20, WORDS_CLEAR ],
  [ 600, 12, WORDS_CLEAR ],
  [ 3000, 12, WORDS_OFF ],
  [ 600, 12, undefined ],
  [ 3000, 12, undefined ],
];
const NEARBY = [[ 160, 12, WORDS_CLEAR ]] as const;

const searchIn = (
  desk: Desk,
  asked: Asked,
  area: Rect,
  stub: number,
  wordsOff: number | undefined,
  sides?: readonly [number, number],
): Point[] | undefined => {
  const { arrow, from, to } = asked;
  const isStrict = wordsOff !== undefined;
  const starts = portsOf(from, to, stub, sides?.[ 0 ]);
  const goals = portsOf(to, from, stub, sides?.[ 1 ]);
  // that side is not the one its end was given
  if (starts.length === 0 || goals.length === 0) return undefined;
  const solids = desk.solids
    .near(area, 0)
    .filter((solid) => !isJoined(solid, asked));
  const walls = [ from, to ].filter((end) => !holds(end, from, to));
  const sections = desk.sections.near(area, 0);
  const foreign = sections.filter(
    (one) =>
      one.id !== arrow.from &&
      one.id !== arrow.to &&
      !isWithin(from, one) &&
      !isWithin(to, one),
  );
  const beside = [ ...solids, ...walls, ...sections ];
  const lanes = LANES.slice(0, beside.length > MANY ? 1 : LANES.length);
  const xs = marks(
    [
      ...beside.flatMap(({ w, x }) =>
        lanes.flatMap((off) => [ x - off, x + w + off ]),
      ),
      ...[ ...starts, ...goals ].map(({ out }) => out.x),
      (Math.max(from.x, to.x) + Math.min(from.x + from.w, to.x + to.w)) / 2,
    ],
    area.x,
    area.x + area.w,
  );
  const ys = marks(
    [
      ...beside.flatMap(({ h, y }) =>
        lanes.flatMap((off) => [ y - off, y + h + off ]),
      ),
      ...[ ...starts, ...goals ].map(({ out }) => out.y),
      (Math.max(from.y, to.y) + Math.min(from.y + from.h, to.y + to.h)) / 2,
    ],
    area.y,
    area.y + area.h,
  );
  const [ nx, ny ] = [ xs.length, ys.length ];
  // what a step to the next line costs: across from a spot, and down from it
  const across = new Float64Array(nx * ny);
  const down = new Float64Array(nx * ny);

  for (let iy = 0; iy < ny; iy += 1)
    for (let ix = 0; ix < nx; ix += 1) {
      across[ iy * nx + ix ] = (xs[ ix + 1 ] ?? Infinity) - (xs[ ix ] ?? 0);
      down[ iy * nx + ix ] = (ys[ iy + 1 ] ?? Infinity) - (ys[ iy ] ?? 0);
    }

  /** every step that has a piece strictly in this rect costs more */
  const charge = (
    { h, w, x, y }: Rect,
    off: number,
    cost: (length: number) => number,
  ) => {
    const [ x1, x2, y1, y2 ] = [ x - off, x + w + off, y - off, y + h + off ];
    const [ left, top ] = [ firstPast(xs, x1), firstPast(ys, y1) ];

    for (let iy = top; iy < ny && (ys[ iy ] ?? 0) < y2; iy += 1)
      for (
        let ix = Math.max(0, left - 1);
        ix < nx - 1 && (xs[ ix ] ?? 0) < x2;
        ix += 1
      )
        across[ iy * nx + ix ] =
          (across[ iy * nx + ix ] ?? 0) +
          cost(Math.min(x2, xs[ ix + 1 ] ?? 0) - Math.max(x1, xs[ ix ] ?? 0));

    for (let ix = left; ix < nx && (xs[ ix ] ?? 0) < x2; ix += 1)
      for (
        let iy = Math.max(0, top - 1);
        iy < ny - 1 && (ys[ iy ] ?? 0) < y2;
        iy += 1
      )
        down[ iy * nx + ix ] =
          (down[ iy * nx + ix ] ?? 0) +
          cost(Math.min(y2, ys[ iy + 1 ] ?? 0) - Math.max(y1, ys[ iy ] ?? 0));
  };
  const never = () => Infinity;

  for (const one of [ ...solids, ...walls ]) charge(one, CLEAR, never);

  for (const one of desk.words.near(area, 0))
    charge(one, wordsOff ?? WORDS_OFF, isStrict ? never : () => LIE);

  for (const one of foreign) charge(one, 0, (length) => length);

  /** a step along a line, nearer than two lines may be, and a step over it */
  const chargeLine = (line: Line, along: number, over: number, off = APART) => {
    const isFlat = line.h === 0;
    const [ own, other ] = isFlat ? [ ys, xs ] : [ xs, ys ];
    const [ at, start, end ] = isFlat
      ? [ line.y, line.x, line.x + line.w ]
      : [ line.x, line.y, line.y + line.h ];
    const [ alongStep, overStep ] = isFlat ? [ across, down ] : [ down, across ];
    const spot = (mine: number, its: number) =>
      isFlat ? mine * nx + its : its * nx + mine;

    for (
      let mine = firstPast(own, at - off);
      mine < own.length && (own[ mine ] ?? 0) < at + off;
      mine += 1
    )
      for (
        let its = Math.max(0, firstPast(other, start) - 1);
        its < other.length - 1 && (other[ its ] ?? 0) < end;
        its += 1
      )
        alongStep[ spot(mine, its) ] = (alongStep[ spot(mine, its) ] ?? 0) + along;
    if (over === 0) return;
    const before = firstPast(own, at - 0.001) - 1;
    if (before < 0 || before >= own.length - 1) return;

    for (
      let its = firstPast(other, start);
      its < other.length && (other[ its ] ?? 0) < end;
      its += 1
    )
      overStep[ spot(before, its) ] = (overStep[ spot(before, its) ] ?? 0) + over;
  };

  for (const edge of desk.edges.near(area, 0)) {
    chargeLine(edge, isStrict ? Infinity : LIE, 0);
    chargeLine(edge, HUG, 0, OFF_EDGE);
  }

  for (const line of desk.lines.near(area, 0))
    if (!isFork(line, arrow)) chargeLine(line, isStrict ? Infinity : LIE, OVER);

  const isOpen = ({ edge, out }: Port) => {
    const [ line ] = linesIn([ edge, out ]);

    return (
      line !== undefined &&
      solids.every((solid) => !isOn(line, solid, NEAR)) &&
      walls.every((wall) => !isOn(line, wall, 0)) &&
      (!isStrict ||
        (desk.words
          .near(line, wordsOff)
          .every((words) => !isOn(line, words, wordsOff)) &&
          desk.lines
            .near(line, APART)
            .every((other) => isFork(other, arrow) || !isAlong(line, other))))
    );
  };
  const spotOf = ({ out }: Port) => xs.indexOf(out.x) + nx * ys.indexOf(out.y);
  const ends = new Map<number, Port>();

  // it comes to a side against the way that side looks
  for (const port of goals)
    if (isOpen(port)) {
      const state = spotOf(port) * 4 + ((port.way + 2) % 4);
      const known = ends.get(state);
      if (!known || known.cost > port.cost) ends.set(state, port);
    }
  const best = new Float64Array(nx * ny * 4).fill(Infinity);
  const last = new Int32Array(nx * ny * 4).fill(-1);
  const begun = new Map<number, Port>();
  const heap = newHeap();
  const left = (spot: number) => {
    const [ x, y ] = [ xs[ spot % nx ] ?? 0, ys[ Math.floor(spot / nx) ] ?? 0 ];

    return (
      Math.max(0, to.x - stub - x, x - to.x - to.w - stub) +
      Math.max(0, to.y - stub - y, y - to.y - to.h - stub)
    );
  };

  for (const port of starts) {
    if (!isOpen(port)) continue;
    const state = spotOf(port) * 4 + port.way;
    if ((best[ state ] ?? 0) <= port.cost) continue;
    best[ state ] = port.cost;
    begun.set(state, port);
    heap.push(port.cost + left(spotOf(port)), state);
  }
  let found: number | undefined;
  let least = Infinity;

  for (let top = heap.pop(); top; top = heap.pop()) {
    const [ rank, state ] = top;
    if (rank >= least) break;
    const cost = best[ state ] ?? Infinity;
    const [ spot, way ] = [ Math.floor(state / 4), state % 4 ];
    if (rank > cost + left(spot) + 0.001) continue;
    const goal = ends.get(state);
    if (goal && cost + goal.cost < least) {
      least = cost + goal.cost;
      found = state;
    }

    for (const next of [ way, (way + 1) % 4, (way + 3) % 4 ]) {
      const to = spot + [ 1, nx, -1, -nx ][ next ]!;
      if (next === 0 && spot % nx === nx - 1) continue;
      if (next === 2 && spot % nx === 0) continue;
      if (to < 0 || to >= nx * ny) continue;
      const step =
        [ across[ spot ], down[ spot ], across[ to ], down[ to ] ][ next ] ?? Infinity;
      const total = cost + step + (next === way ? 0 : TURN);
      if (total >= (best[ to * 4 + next ] ?? 0)) continue;
      best[ to * 4 + next ] = total;
      last[ to * 4 + next ] = state;
      heap.push(total + left(to), to * 4 + next);
    }
  }
  if (found === undefined) return undefined;
  const way: Point[] = [ ends.get(found)?.at ?? { x: 0, y: 0 } ];
  let state = found;

  for (;;) {
    const spot = Math.floor(state / 4);
    way.push({ x: xs[ spot % nx ] ?? 0, y: ys[ Math.floor(spot / nx) ] ?? 0 });
    const before = last[ state ] ?? -1;
    if (before === -1) break;
    state = before;
  }
  const start = begun.get(state);
  if (start) way.push(start.at);

  return tidied(way.toReversed());
};

/** where an arrow may leave a part or come to it: the middle of a side first, then beside it */
const portsOf = (end: End, other: End, stub: number, only?: number): Port[] => {
  // the other lies in it: it goes from the inner side of the edge
  const isInside = isWithin(other, end);
  const middle = { x: end.x + end.w / 2, y: end.y + end.h / 2 };
  const facing = givenPoint(other) ?? {
    x: other.x + other.w / 2,
    y: other.y + other.h / 2,
  };
  const place = end.place && readPlace(end.place);
  const given = givenPoint(end);

  return (only === undefined ? SIDES : [ only ]).flatMap((side) => {
    if (place?.is === 'edge' && EDGE_WAYS[ place.edge ] !== side) return [];
    const isFlat = side === 1 || side === 3;
    const [ long, deep ] = isFlat ? [ end.w, end.h ] : [ end.h, end.w ];
    const reach = Math.max(0, long / 2 - (end.isRound ? long / 6 : CORNER));
    const toward = isFlat ? facing.x - middle.x : facing.y - middle.y;
    const offs = given
      ? [ isFlat ? given.x - middle.x : given.y - middle.y ]
      : new Set([
          0,
          ...(place ? [] : PORTS.filter((off) => Math.abs(off) <= reach)),
          ...(!place && Math.abs(toward) <= reach ? [ toward ] : []),
        ]);
    const sign = side < 2 ? 1 : -1;
    const way = isInside ? (side + 2) % 4 : side;
    const out = isInside ? -sign * stub : sign * stub;

    return [ ...offs ].map((off): Port => {
      const edge =
        sign * (deep / 2 - (end.isRound ? curveAt(off, long, deep) : 0));
      const at =
        given ??
        (isFlat
          ? { x: middle.x + off, y: middle.y + edge }
          : { x: middle.x + edge, y: middle.y + off });
      const outer = sign * (deep / 2);

      return {
        at,
        cost: (given ? 0 : Math.abs(off) * OFF_MIDDLE) + stub,
        edge: !given
          ? at
          : isFlat
            ? { x: at.x, y: middle.y + outer }
            : { x: middle.x + outer, y: at.y },
        out: isFlat
          ? { x: at.x, y: middle.y + sign * (deep / 2) + out }
          : { x: middle.x + sign * (deep / 2) + out, y: at.y },
        way,
      };
    });
  });
};

/** how far in from its box a round edge lies there */
const curveAt = (off: number, long: number, deep: number) =>
  // a spot has no edge
  deep === 0
    ? 0
    : (deep / 2) * (1 - Math.sqrt(Math.max(0, 1 - (off / (long / 2)) ** 2)));

/** the words stand beside their line and on nothing; where no such place is, by its middle all the same */
const wordsBeside = (
  desk: Desk,
  { arrow }: Asked,
  corners: readonly Point[],
): Words => {
  const words = arrowLines(arrow.text ?? '');
  // the longest piece has the most room
  const pieces = linesIn(corners).toSorted((a, b) => b.w + b.h - (a.w + a.h));
  const shapes = WORDS_WIDE.flatMap((wide, index) => {
    const { isTorn: isBroken, lines, widest } = linesOf(words, wide);

    // a tall stack of short words reads worse than a wider gap
    const isStack = wide < 60 && lines > 2;

    return (isBroken || isStack) && index > 0
      ? []
      : [{ h: lines * WORDS_LINE, isBroken, w: Math.ceil(widest) + 1 }];
  });
  const spotsAt = (
    { h: high, w: wide, x: left, y: top }: Rect,
    shape: (typeof shapes)[ number ],
    share: number,
  ): Words[] => {
    const { h, w } = shape;
    const [ x, y ] = [ left + wide * share, top + high * share ];

    return high === 0
      ? [
          { ...shape, align: 'center', x: x - w / 2, y: y - BESIDE - h },
          { ...shape, align: 'center', x: x - w / 2, y: y + BESIDE },
        ]
      : [
          { ...shape, align: 'left', x: x + BESIDE + 2, y: y - h / 2 },
          { ...shape, align: 'right', x: x - BESIDE - 2 - w, y: y - h / 2 },
        ];
  };
  const spots = shapes.flatMap((shape) =>
    pieces
      .filter(({ h, w }) => (h === 0 ? w >= shape.w : h >= shape.h))
      .flatMap((piece) =>
        SHARES.flatMap((share) => spotsAt(piece, shape, share)),
      ),
  );
  const isFree = (one: Words) =>
    desk.solids.near(one, 2).length === 0 &&
    desk.words.near(one, 4).length === 0 &&
    desk.lines.near(one, 2).length === 0 &&
    pieces.every((piece) => !isOn(piece, one, 2));
  const free = spots.filter(isFree);
  const clear = free.filter((one) => desk.edges.near(one, 2).length === 0);
  // nearer to another arrow than to its own they read as that one's words
  const best =
    clear.find((one) => desk.lines.near(one, WORDS_CLEAR).length === 0) ??
    clear[ 0 ];
  if (best) return { ...best, isFree: true };
  const [ longest ] = pieces;
  const [ shape ] = shapes;
  const middle = longest && shape && spotsAt(longest, shape, 0.5)[ 0 ];

  return {
    ...(free[ 0 ] ?? spots[ 0 ] ?? middle ?? NOWHERE),
    isFree: false,
  };
};
const NOWHERE = { align: 'center', h: 0, w: 0, x: 0, y: 0 } as const;
/** the words of an arrow on one line, else on more */
/** an arrow's words are never wider */
export const WIDEST_WORDS = 160;
/** a word of them would stand on two lines */
export const isTornOnArrow = (text: string) =>
  linesOf(arrowLines(text), WIDEST_WORDS).isTorn;
const arrowLines = (text: string) =>
  text.split('\n').map((line) => ({ face: 'arrow', text: line }) as const);
const WORDS_WIDE = [ WIDEST_WORDS, 110, 72, 52 ];
/** where along a piece they may stand, its middle first */
const SHARES = [ 0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9 ];

/** each straight piece as a rect with no width */
export const linesIn = (corners: readonly Point[]): Rect[] =>
  corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return {
      h: Math.abs(to.y - from.y),
      w: Math.abs(to.x - from.x),
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
    };
  });

/** no corner twice, and none on a straight piece */
const tidied = (corners: readonly Point[]): Point[] =>
  corners
    .filter(({ x, y }, index) => {
      const before = corners[ index - 1 ];

      return !before || before.x !== x || before.y !== y;
    })
    .filter(({ x, y }, index, all) => {
      const [ before, after ] = [ all[ index - 1 ], all[ index + 1 ] ];

      return (
        !before ||
        !after ||
        !(
          (before.x === x && after.x === x) ||
          (before.y === y && after.y === y)
        )
      );
    });

/** two boxes that lie on each other, a line's piece too, or nearer to it than `off` */
export const isOn = (line: Rect, { h, w, x, y }: Rect, off: number) =>
  line.x < x + w + off &&
  line.x + line.w > x - off &&
  line.y < y + h + off &&
  line.y + line.h > y - off;

/** two lines that run together, for longer than a crossing does */
export const isAlong = (one: Rect, other: Rect, off = APART) => {
  const wide =
    Math.min(one.x + one.w, other.x + other.w) - Math.max(one.x, other.x);
  const high =
    Math.min(one.y + one.h, other.y + other.h) - Math.max(one.y, other.y);

  return (
    (one.h === 0 && other.h === 0 && wide > 0 && -high < off) ||
    (one.w === 0 && other.w === 0 && high > 0 && -wide < off)
  );
};

const around = (rects: readonly Rect[], off: number): Rect => {
  const x = Math.min(...rects.map((one) => one.x)) - off;
  const y = Math.min(...rects.map((one) => one.y)) - off;

  return {
    h: Math.max(...rects.map((one) => one.y + one.h)) + off - y,
    w: Math.max(...rects.map((one) => one.x + one.w)) + off - x,
    x,
    y,
  };
};

const marks = (all: readonly number[], from: number, to: number) =>
  [ ...new Set(all.filter((one) => one >= from && one <= to)) ].toSorted(
    (a, b) => a - b,
  );

/** the first one larger than this */
const firstPast = (sorted: readonly number[], value: number) => {
  let [ low, high ] = [ 0, sorted.length ];

  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sorted[ middle ] ?? 0) > value) high = middle;
    else low = middle + 1;
  }

  return low;
};

/** things on the desk by the square they lie in, so no arrow looks at all of them */
const shelf = <One extends Rect>(): Shelf<One> => {
  const squares = new Map<string, One[]>();
  const wide: One[] = [];
  const spread = ({ h, w, x, y }: Rect, off: number) =>
    [
      Math.floor((x - off) / SQUARE),
      Math.floor((x + w + off) / SQUARE),
      Math.floor((y - off) / SQUARE),
      Math.floor((y + h + off) / SQUARE),
    ] as const;
  const all: One[] = [];

  return {
    add: (one) => {
      all.push(one);
      const [ x1, x2, y1, y2 ] = spread(one, 0);
      if ((x2 - x1 + 1) * (y2 - y1 + 1) > 64) {
        wide.push(one);

        return;
      }

      for (let x = x1; x <= x2; x += 1)
        for (let y = y1; y <= y2; y += 1) {
          const key = `${ x } ${ y }`;
          const here = squares.get(key);
          if (here) here.push(one);
          else squares.set(key, [ one ]);
        }
    },
    near: (rect, off) => {
      const [ x1, x2, y1, y2 ] = spread(rect, off);
      const isNear = (one: One) => isOn(one, rect, off);
      if ((x2 - x1 + 1) * (y2 - y1 + 1) > all.length) return all.filter(isNear);
      const found = new Set(wide.filter(isNear));

      for (let x = x1; x <= x2; x += 1)
        for (let y = y1; y <= y2; y += 1)
          for (const one of squares.get(`${ x } ${ y }`) ?? [])
            if (isNear(one)) found.add(one);

      return [ ...found ];
    },
  };
};
const SQUARE = 256;

/** the least first; of two alike the one that came first, so the same drawing always gives the same way */
const newHeap = () => {
  const items: [rank: number, state: number, turn: number][] = [];
  let turn = 0;
  const isLess = (a: number, b: number) => {
    const [ one, other ] = [ items[ a ], items[ b ] ];
    if (!one || !other) return false;

    return one[ 0 ] < other[ 0 ] || (one[ 0 ] === other[ 0 ] && one[ 2 ] < other[ 2 ]);
  };
  const swap = (a: number, b: number) => {
    const [ one, other ] = [ items[ a ], items[ b ] ];
    if (one && other) [ items[ a ], items[ b ] ] = [ other, one ];
  };

  return {
    pop: () => {
      const [ top ] = items;
      const end = items.pop();
      if (!top || !end) return undefined;
      if (items.length > 0) items[ 0 ] = end;

      for (let at = 0; ;) {
        const [ one, other ] = [ 2 * at + 1, 2 * at + 2 ];
        const small = isLess(other, one) ? other : one;
        if (!isLess(small, at)) break;
        swap(small, at);
        at = small;
      }

      return top;
    },
    push: (rank: number, state: number) => {
      turn += 1;
      items.push([ rank, state, turn ]);

      for (let at = items.length - 1; at > 0;) {
        const above = (at - 1) >> 1;
        if (!isLess(at, above)) break;
        swap(at, above);
        at = above;
      }
    },
  };
};

/** nearer to a part than this, a line reads as its edge */
const NEAR = 4;
/** and a way that is searched keeps this far from it */
const CLEAR = 8;
/** two lines nearer than this read as one */
const APART = 6;
/** a line nearer than this to a section's edge reads as part of it; in a narrow place it may still be */
const OFF_EDGE = 12;
/** lines beside a part an arrow may take, from the nearest on */
const LANES = [ 12, 22, 32 ];
/** among more parts than this one line beside each is choice enough, and nobody waits */
const MANY = 80;
const PORTS = [ -8, 8, -16, 16, -32, 32, -48, 48, -64, 64 ];
/** what a turn, a crossing, a px off the middle of a side and a step on another arrow are worth, in px of way */
const TURN = 36;
const OVER = 48;
const OFF_MIDDLE = 0.6;
const HUG = 100;
const LIE = 2000;
const WORDS_LINE = 16;
const BESIDE = 5;

type Parts = ReadonlyMap<string, BlueprintPart>;

/** a drawing with its arrows worked out */
interface Laid {
  parts:  Parts;
  rects:  ReadonlyMap<string, Rect>;
  routes: ReadonlyMap<string, Route>;
}

export interface Route {
  corners: Point[];
  /** it goes a long way, round its own parts too, for its words alone */
  isLoop?: boolean;
  words?:  Words;
}

interface Words extends Rect {
  align:     'center' | 'left' | 'right';
  /** one of them stands on two lines: it is wider than an arrow's words may be */
  isBroken?: boolean;
  /** it stands on nothing */
  isFree?:   boolean;
}

interface Asked {
  arrow:  Arrow;
  /** the way with nothing between its ends */
  direct: Point[];
  from:   End;
  id:     string;
  /** the same with a small step still in it */
  plain:  Point[];
  to:     End;
}

interface End extends PlacedEnd {
  isRound: boolean;
}

interface Solid extends Rect {
  id: string;
}

interface Line extends Rect {
  /** none is a section's edge */
  arrow?: Arrow;
}

/** `out` is where it may turn for the first time; the ways are right, down, left, up: 0 to 3 */
type Port = PlainPort;

interface Shelf<One> {
  add:  (one: One) => void;
  near: (rect: Rect, off: number) => One[];
}

interface Desk {
  edges:    Shelf<Line>;
  lines:    Shelf<Line>;
  sections: Shelf<Solid>;
  solids:   Shelf<Solid>;
  words:    Shelf<Rect>;
}
