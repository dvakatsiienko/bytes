import type { CSSProperties, ReactNode } from 'react';
import { memo } from 'react';
import { useViewportStore, ViewportPortal } from '@xyflow/react';

import { isOn } from '../../layout/index.ts';
import type { Route, Seen } from '../../layout/index.ts';
import { isLevel, kindOf } from '../../wire/index.ts';
import type { BlueprintSpot, CommentView } from '../../wire/index.ts';
import type { Point } from '@/blueprint/place.ts';
import { middleOf, pointOf } from '@/blueprint/place.ts';
import type { Rect } from '@/geometry';
import { spreadPoints } from '@/geometry';
import { Bubble, BUBBLE_PX } from '@/screen';

/** where each mark stands, in px of the window from the canvas's own corner: on a part's corner, on an arrow, on an empty spot */
export const marksAt = (props: MarksProps, zoom: number) => {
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
    // over the part they are about, in rows no wider than it, and never over the one beside it
    const isLeftward = part !== undefined;
    const across = Math.min(
      comments.length,
      Math.max(LEAST_ROW, Math.floor(((part?.w ?? 0) * zoom) / STEP)),
    );
    const block = { across, down: Math.ceil(comments.length / across) };
    const from = offWords({ x: at.x * zoom, y: at.y * zoom }, block, {
      isLeftward,
      // an arrow's own mark stands by its words, so by a tile too
      isFree: 'part' in spot && part === undefined,
      own:    'part' in spot ? spot.part : undefined,
      taken,
      tiles,
      words,
    });

    const marks = comments.map((mark, index) => ({
      mark,
      x: from.x + (isLeftward ? -1 : 1) * (index % across) * STEP,
      y: from.y - Math.floor(index / across) * STEP,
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

  return placed.map(({ mark, ...own }, index) => {
    const { x, y } = spots[ index ] ?? own;

    return { mark, x, y };
  });
};
/** what of the window a mark covers: it stands on its spot */
export const markRect = ({ x, y }: Point): Rect => ({
  h: BUBBLE_PX,
  w: BUBBLE_PX,
  x,
  y: y - BUBBLE_PX,
});

/** the comments on a drawing, each where it was said */
export const Marks = memo((props: MarksProps) => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const markListJSX = marksAt(props, zoom).map(({ mark, x, y }) => {
    return (
      <Bubble
        key = { mark.number }
        comment = { mark }
        home = { props.home }
        isOpen = { mark.number === props.openComment }
        style = {{ left: x / zoom, pointerEvents: 'all', top: y / zoom }}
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

/** from one mark to the next, in window px */
const STEP = BUBBLE_PX + 2;
/** so many stand side by side on a part that is narrower, on an arrow and on an empty spot */
const LEAST_ROW = 3;
/** where a row of marks begins so that it hides no arrow's words, the nearest such spot; its own where none is near, all in window px */
const offWords = (
  at: Point,
  { across, down }: { across: number; down: number },
  { isFree, isLeftward, own, taken, tiles, words }: Around,
): Point => {
  const boxAt = (from: Point): Rect => ({
    h: (down - 1) * STEP + BUBBLE_PX,
    w: across * STEP,
    x: from.x - (isLeftward ? (across - 1) * STEP : 0),
    y: from.y - (down - 1) * STEP - BUBBLE_PX,
  });
  const isClearOf = (from: Point, all: readonly Rect[]) => {
    const box = boxAt(from);

    return !all.some((one) => isOn(box, one, 0));
  };
  const { h, w, x, y } = boxAt(at);
  const reach = {
    h: h + 4 * STEP,
    w: w + 4 * STEP,
    x: x - 2 * STEP,
    y: y - 2 * STEP,
  };
  const isNear = (one: Rect) => isOn(reach, one, 0);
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

const markAt = (
  {
    before,
    rects,
    routes,
    seen,
  }: Pick<MarksProps, 'before' | 'rects' | 'routes' | 'seen'>,
  spot: BlueprintSpot,
): Point | undefined => {
  if (!('part' in spot)) return pointOf(rects, seen, spot, before);
  const route = routes.get(seen.drawnAs(spot.part));
  // past the words of an arrow, which stand by its middle
  if (route?.words)
    return { x: route.words.x + route.words.w + 2, y: route.words.y + 6 };
  if (route) return middleOf(route);
  const rect = rects.get(spot.part);

  return rect && { x: rect.x + rect.w, y: rect.y };
};

export interface MarksProps {
  /** the places before he took hold of a side of a section: what is said in its room stands still */
  before:      ReadonlyMap<string, Rect> | undefined;
  comments:    readonly CommentView[];
  home:        string;
  /** it is said on what a closed level holds */
  isAway:      (spot: BlueprintSpot) => boolean;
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
