import type { CommentView, ElementBox, ScreenView } from '../../wire/index.ts';
import { spreadPoints } from '@/geometry';
import { Bubble, BUBBLE_PX } from '@/screen/bubble';

/**
 * A comment's bubble at the top right corner of its element, the same size in
 * the window at every zoom. Bubbles that would cover each other stand side by side.
 */
export const Bubbles = (props: BubblesProps) => {
  const { screen, zoom } = props;
  const inside = (value: number, size: number) =>
    Math.min(size, Math.max(0, value));
  const shown = props.comments.flatMap((comment) => {
    const box = props.boxes.get(comment.number);

    // with them off he sees the one he opened from the list
    return box && (props.hasNumbers || comment.number === props.openComment)
      ? [
          {
            comment,
            corner: {
              x: inside(box.x + box.w, screen.w) * zoom,
              y: inside(box.y, screen.h) * zoom,
            },
          },
        ]
      : [];
  });
  const spots = spreadPoints(
    shown.map(({ corner }) => corner),
    BUBBLE_PX + 2,
  );

  return shown.map(({ comment, corner }, index) => {
    const spot = spots[ index ] ?? corner;

    return (
      <Bubble
        key = { comment.number }
        comment = { comment }
        home = { props.design }
        isOpen = { comment.number === props.openComment }
        style = {{
          left: `calc(${ corner.x / zoom }px + ${ spot.x - corner.x }px / var(--zoom, 1))`,
          top:  `calc(${ corner.y / zoom }px + ${ spot.y - corner.y }px / var(--zoom, 1))`,
        }}
        onTie = { props.onTie }
      />
    );
  });
};

interface BubblesProps {
  screen:      ScreenView;
  boxes:       ReadonlyMap<number, ElementBox>;
  comments:    readonly CommentView[];
  design:      string;
  openComment: number | undefined;
  /** near the zoom of the moment: it decides which bubbles would touch */
  zoom:        number;
  onTie:       (() => void) | undefined;
  hasNumbers:  boolean;
}
