import type { CSSProperties, ReactNode } from 'react';
import { memo } from 'react';
import { useViewportStore, ViewportPortal } from '@xyflow/react';

import type { Route, Seen } from '../../layout/index.ts';
import { linesIn } from '../../layout/index.ts';
import { commentPath, isLevel, kindOf } from '../../wire/index.ts';
import type { CanvasSpot, CommentView } from '../../wire/index.ts';
import { Bubble, BUBBLE_PX } from '@/board';
import type { Rect } from '@/geometry';
import { spreadPoints } from '@/geometry';
import { openInPlace } from '@/nav';
import { plainWords } from '@/words';

/** the comments on a drawing, each where it was said: on a part's corner, on an arrow, on an empty spot */
export const Marks = memo((props: MarksProps) => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const groups = new Map<string, CommentView[]>();

  for (const comment of props.comments) {
    // one whose place is gone has none
    if (comment.place.is !== 'here' || !comment.spot) continue;
    // one in a closed level is counted on its tile
    if (props.isAway(comment.spot)) continue;
    const key = JSON.stringify(comment.spot);
    groups.set(key, [ ...(groups.get(key) ?? []), comment ]);
  }
  const words =
    zoom < LEAST_READ
      ? []
      : [ ...props.routes.values() ].flatMap((route) =>
          route.words ? [ scaled(route.words, zoom) ] : [],
        );
  const taken: Rect[] = [];
  // on another part, or on a closed level, a mark would be read as said of that one
  const tiles = [ ...props.rects ].flatMap(([ id, rect ]) => {
    const part = props.seen.parts.get(id);

    return kindOf(id) === 'section' && !(isLevel(part) && !props.open.has(id))
      ? []
      : [{ id, rect: scaled(rect, zoom) }];
  });
  const placed = [ ...groups.values() ].flatMap((comments) => {
    const spot = comments[ 0 ]?.spot;
    const at = spot && markAt(props, spot);
    if (!at) return [];
    const part = 'part' in spot ? props.rects.get(spot.part) : undefined;
    const room = part
      ? Math.max(1, Math.floor((part.w * zoom) / STEP))
      : SIDE_BY_SIDE;
    const { hidden, shown } = crowdOf(comments, room, props.openComment);
    const row = [ ...shown, ...(hidden.length > 0 ? [ hidden ] : []) ];
    // over the part they are about, and never over the one beside it
    const isLeftward = part !== undefined;
    const from = offWords({ x: at.x * zoom, y: at.y * zoom }, row.length, {
      isLeftward,
      // an arrow's own mark stands by its words, so by a tile too
      isFree: 'part' in spot && part === undefined,
      own:    'part' in spot ? spot.part : undefined,
      taken,
      tiles,
      words,
    });

    const marks = row.map((mark, index) => ({
      mark,
      x: from.x + (isLeftward ? -index : index) * STEP,
      y: from.y,
    }));
    // as far from the next as one mark is from another
    taken.push(
      ...marks.map(({ x, y }) => ({
        h: BUBBLE_PX + 4,
        w: STEP,
        x,
        y: y - STEP,
      })),
    );

    return marks;
  });
  const spots = spreadPoints(placed, STEP);
  const markListJSX = placed.map(({ mark, x, y }, index) => {
    const spot = spots[ index ] ?? { x, y };
    const style = {
      left:          spot.x / zoom,
      pointerEvents: 'all',
      top:           spot.y / zoom,
    } as const;
    if (Array.isArray(mark)) {
      // from the open one on, and round again: each has its turn
      const first =
        mark.find(({ number }) => number > (props.openComment ?? 0)) ?? mark[ 0 ];

      return first ? (
        <a
          key = { `more-${ first.number }` }
          aria-label = { `${ mark.length } more comments` }
          className = 'loupe-bubble absolute z-10 grid place-items-center rounded-full border-2 border-card bg-muted text-xs font-semibold text-foreground tabular-nums shadow-[0_3px_8px_-2px_rgb(0_0_0/0.35)]'
          data-bubble = 'more'
          draggable = { false }
          href = { commentPath(props.home, first.number) }
          style = {{ ...style, height: BUBBLE_PX, width: BUBBLE_PX }}
          tabIndex = { -1 }
          title = { mark
            .map(
              ({ number, words }) =>
                `${ number }: ${ plainWords(words[ 0 ]?.text ?? '') }`,
            )
            .join('\n') }
          onClick = { openInPlace }>
          +{ mark.length }
        </a>
      ) : null;
    }

    return (
      <Bubble
        key = { mark.number }
        comment = { mark }
        home = { props.home }
        isOpen = { mark.number === props.openComment }
        style = { style }
      />
    );
  });

  return (
    <ViewportPortal>
      <div
        className = 'absolute z-4000'
        style = {{ '--zoom': zoom } as CSSProperties}>
        { markListJSX }
      </div>
    </ViewportPortal>
  );
});

/** what of the comments on one spot has room to stand there, the open one always, and the rest, which one mark counts */
const crowdOf = (
  comments: readonly CommentView[],
  room: number,
  open: number | undefined,
) => {
  if (comments.length <= room) return { hidden: [], shown: comments };
  const kept = comments.slice(0, room - 1);
  const opened = comments.find(({ number }) => number === open);
  if (opened && !kept.includes(opened)) kept.splice(-1, 1, opened);

  // no room for a count beside the open one: the list has them all
  if (opened && room === 1) return { hidden: [], shown: [ opened ] };

  return {
    hidden: comments.filter((comment) => !kept.includes(comment)),
    shown:  kept,
  };
};
/** from one mark to the next, in screen px */
const STEP = BUBBLE_PX + 2;
/** where a row of marks begins so that it hides no arrow's words, the nearest such spot; its own where none is near, all in screen px */
const offWords = (
  at: Point,
  count: number,
  { isFree, isLeftward, own, taken, tiles, words }: Around,
): Point => {
  const boxAt = (from: Point): Rect => ({
    h: BUBBLE_PX,
    w: count * STEP,
    x: from.x - (isLeftward ? (count - 1) * STEP : 0),
    y: from.y - BUBBLE_PX,
  });
  const isClearOf = (from: Point, all: readonly Rect[]) => {
    const box = boxAt(from);

    return !all.some((one) => isOver(box, one));
  };
  const { h, w, x, y } = boxAt(at);
  const reach = {
    h: h + 4 * STEP,
    w: w + 4 * STEP,
    x: x - 2 * STEP,
    y: y - 2 * STEP,
  };
  const isNear = (one: Rect) => isOver(reach, one);
  // every mark is worked out at each step of a zoom, so only what is near is looked at twice
  const said = words.filter(isNear);
  const marks = [ ...said, ...taken.filter(isNear) ];
  const isFine = isClearOf(at, marks);
  if (isFine && !isFree) return at;
  const others = tiles.filter(({ id, rect }) => id !== own && isNear(rect));
  const all = [ ...marks, ...others.map(({ rect }) => rect) ];
  if (isFine && isClearOf(at, all)) return at;

  // with no room for all of it, an arrow's words come first
  for (const near of [ all, marks, said ]) {
    const free = NEAR.map(([ left, top ]) => ({
      x: at.x + left,
      y: at.y + top,
    })).find((from) => isClearOf(from, near));
    if (free) return free;
  }

  return at;
};
const isOver = (one: Rect, other: Rect) =>
  one.x < other.x + other.w &&
  one.x + one.w > other.x &&
  one.y < other.y + other.h &&
  one.y + one.h > other.y;
const scaled = ({ h, w, x, y }: Rect, zoom: number): Rect => ({
  h: h * zoom,
  w: w * zoom,
  x: x * zoom,
  y: y * zoom,
});
/** below it the words of an arrow are under 5 px, and nobody reads them */
const LEAST_READ = 0.4;
/** half a mark apart, the nearest first */
const NEAR = [ -4, -3, -2, -1, 0, 1, 2, 3, 4 ]
  .flatMap((x, _, all) =>
    all.map((y) => [ (x * STEP) / 2, (y * STEP) / 2 ] as const),
  )
  .toSorted((a, b) => Math.hypot(...a) - Math.hypot(...b));
/** on an arrow or an empty spot, where a part is never far */
const SIDE_BY_SIDE = 2;

/** the line he writes in, beside the spot he pressed and never past the window's edge */
export const LineHolder = (props: { at: Point; children: ReactNode }) => {
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);

  return (
    <div
      className = 'absolute z-20'
      style = {{
        left: `clamp(12px, ${ x + props.at.x * zoom + 10 }px, calc(100% - 316px))`,
        top:  `clamp(72px, ${ y + props.at.y * zoom + 10 }px, calc(100% - 140px))`,
      }}>
      { props.children }
    </div>
  );
};

/** where a spot is on the canvas; none once its section is gone, and at the edge of one that got smaller */
export const pointOf = (
  rects: ReadonlyMap<string, Rect>,
  seen: Seen,
  { at, in: section }: Extract<CanvasSpot, { at: unknown }>,
): Point | undefined => {
  const [ x, y ] = seen.seenAt(section, at);
  if (section === undefined) return { x, y };
  const around = rects.get(section);

  return (
    around && {
      x: around.x + Math.min(x, around.w),
      y: around.y + Math.min(y, around.h),
    }
  );
};

const markAt = (
  { rects, routes, seen }: Pick<MarksProps, 'rects' | 'routes' | 'seen'>,
  spot: CanvasSpot,
): Point | undefined => {
  if (!('part' in spot)) return pointOf(rects, seen, spot);
  const route = routes.get(seen.drawnAs(spot.part));
  // past the words of an arrow, which stand by its middle
  if (route?.words)
    return { x: route.words.x + route.words.w + 2, y: route.words.y + 6 };
  if (route) return middleOf(route);
  const rect = rects.get(spot.part);

  return rect && { x: rect.x + rect.w, y: rect.y };
};

/** the middle of an arrow's longest piece */
export const middleOf = (route: Route | undefined): Point | undefined => {
  const [ longest ] = linesIn(route?.corners ?? []).toSorted(
    (a, b) => b.w + b.h - (a.w + a.h),
  );

  return (
    longest && { x: longest.x + longest.w / 2, y: longest.y + longest.h / 2 }
  );
};

export interface Point {
  x: number;
  y: number;
}

interface MarksProps {
  comments:    readonly CommentView[];
  home:        string;
  /** it is said on what a closed level holds */
  isAway:      (spot: CanvasSpot) => boolean;
  /** the levels that are open */
  open:        ReadonlySet<string>;
  openComment: number | undefined;
  rects:       ReadonlyMap<string, Rect>;
  routes:      ReadonlyMap<string, Route>;
  seen:        Seen;
}

interface Around {
  /** no part is its own: it lies on none */
  isFree:     boolean;
  /** it grows to the left from where it begins */
  isLeftward: boolean;
  /** the part they are said of */
  own:        string | undefined;
  /** the marks that stand already */
  taken:      readonly Rect[];
  /** what is one thing to look at: a part, or a level that is closed */
  tiles:      readonly { id: string; rect: Rect }[];
  words:      readonly Rect[];
}
