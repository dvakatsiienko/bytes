import type { CommentView, ElementBox, ScreenView } from '../../wire/index.ts';
import { spreadPoints } from '@/geometry';

/**
 * Where each bubble stands: at the top right corner of its element. Those that would cover each other stand side by
 * side, whichever screens they are on: far out one screen's would lie on the next one's.
 */
export const bubbleSpots = ({
  boxes,
  comments,
  screens,
  size,
  zoom,
}: Shown) => {
  const placed = screens.flatMap((screen) =>
    comments.flatMap(({ number, screen: on }) => {
      const box =
        on === screen.file ? boxes.get(screen.file)?.get(number) : undefined;

      return box
        ? [
            {
              corner: {
                x: inside(box.x + box.w, screen.w),
                y: inside(box.y, screen.h),
              },
              number,
              screen,
            },
          ]
        : [];
    }),
  );
  const own = placed.map(({ corner, screen }) => ({
    x: (screen.x + corner.x) * zoom,
    y: (screen.y + corner.y) * zoom,
  }));
  const spread = spreadPoints(own, size + 2);

  return new Map(
    placed.map(({ corner, number }, index): [number, BubbleSpot] => {
      const { x, y } = own[ index ] ?? corner;
      const spot = spread[ index ] ?? { x, y };

      return [ number, { aside: { x: spot.x - x, y: spot.y - y }, corner }];
    }),
  );
};
const inside = (value: number, size: number) =>
  Math.min(size, Math.max(0, value));

interface Shown {
  /** by the file of the screen, then by the number of the comment */
  boxes:    ReadonlyMap<string, ReadonlyMap<number, ElementBox>>;
  comments: readonly CommentView[];
  screens:  readonly ScreenView[];
  /** of a bubble, in window px */
  size:     number;
  /** near the zoom of the moment: it decides which would touch */
  zoom:     number;
}
export interface BubbleSpot {
  /** how far it stepped aside, in window px */
  aside:  { x: number; y: number };
  /** in the screen's own px */
  corner: { x: number; y: number };
}
