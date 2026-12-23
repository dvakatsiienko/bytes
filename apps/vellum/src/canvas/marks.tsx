import type { CSSProperties, ReactNode } from 'react';
import { memo } from 'react';
import { useViewportStore, ViewportPortal } from '@xyflow/react';

import type { Route } from '../../layout/index.ts';
import { linesIn } from '../../layout/index.ts';
import type { CanvasSpot, CommentView } from '../../wire/index.ts';
import { Bubble, BUBBLE_PX } from '@/board';
import type { Rect } from '@/geometry';
import { spreadPoints } from '@/geometry';

/** the comments on a drawing, each where it was said: on a part's corner, on an arrow, on an empty spot */
export const Marks = memo((props: MarksProps) => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const placed = props.comments.flatMap((comment) => {
    // one whose place is gone has none
    const at =
      comment.place.is === 'here' &&
      comment.spot &&
      markAt(props.rects, props.routes, comment.spot);

    return at ? [{ at, comment }] : [];
  });
  const spots = spreadPoints(
    placed.map(({ at }) => ({ x: at.x * zoom, y: at.y * zoom })),
    BUBBLE_PX + 2,
  );
  const markListJSX = placed.map(({ at, comment }, index) => {
    const { x, y } = spots[ index ] ?? at;

    return (
      <Bubble
        key = { comment.number }
        comment = { comment }
        home = { props.home }
        isOpen = { comment.number === props.openComment }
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
  { at: [ x, y ], in: section }: Extract<CanvasSpot, { at: unknown }>,
): Point | undefined => {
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
  rects: ReadonlyMap<string, Rect>,
  routes: ReadonlyMap<string, Route>,
  spot: CanvasSpot,
): Point | undefined => {
  if (!('part' in spot)) return pointOf(rects, spot);
  const route = routes.get(spot.part);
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
  openComment: number | undefined;
  rects:       ReadonlyMap<string, Rect>;
  routes:      ReadonlyMap<string, Route>;
}
