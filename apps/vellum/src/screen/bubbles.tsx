import type { CommentView } from '../../wire/index.ts';
import { Bubble } from '@/screen/bubble';
import type { BubbleSpot } from '@/screen/bubble-spots.ts';

/** the bubbles of one screen's comments, the same size in the window at every zoom */
export const Bubbles = (props: BubblesProps) => {
  return props.comments.map((comment) => {
    const spot = props.spots.get(comment.number);
    if (!spot) return null;
    const { aside, corner } = spot;

    return (
      <Bubble
        key = { comment.number }
        comment = { comment }
        home = { props.design }
        isOpen = { comment.number === props.openComment }
        style = {{
          left: `calc(${ corner.x }px + ${ aside.x }px / var(--zoom, 1))`,
          top:  `calc(${ corner.y }px + ${ aside.y }px / var(--zoom, 1))`,
        }}
        onTie = { props.onTie }
      />
    );
  });
};

interface BubblesProps {
  comments:    readonly CommentView[];
  design:      string;
  openComment: number | undefined;
  spots:       ReadonlyMap<number, BubbleSpot>;
  onTie:       (() => void) | undefined;
}
