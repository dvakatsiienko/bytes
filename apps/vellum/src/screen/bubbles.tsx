import { MessageSquareIcon } from 'lucide-react';

import type { CommentView, ElementBox, ScreenView } from '../../wire/index.ts';
import { screenPath } from '../../wire/index.ts';
import { spreadPoints } from '@/geometry';
import { handleLinkClick } from '@/nav';
import { Bubble, BUBBLE_PX } from '@/screen/bubble';

/**
 * A comment's bubble at the top right corner of its element, the same size in
 * the window at every zoom. Bubbles that would cover each other stand side by side.
 */
export const Bubbles = (props: BubblesProps) => {
  const { screen, zoom } = props;
  const inside = (value: number, size: number) =>
    Math.min(size, Math.max(0, value));
  const placed = props.comments.filter(({ number }) => props.boxes.has(number));
  // zoomed far out they would lie over the screens around: one mark says how many
  const isCrowd =
    !props.hasAllNumbers &&
    placed.length > 1 &&
    placed.length * CROWD_PX ** 2 > screen.w * zoom * screen.h * zoom;
  const isShown = (number: number) => !isCrowd || number === props.openComment;
  const shown = placed.flatMap((comment) => {
    const box = props.boxes.get(comment.number);

    return box && isShown(comment.number)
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

  const bubbleListJSX = shown.map(({ comment, corner }, index) => {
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

  return (
    <>
      { isCrowd ? (
        <a
          data-crowd
          aria-label = { `${ placed.length } comments on ${ screen.title }` }
          className = 'lens-crowd absolute z-10 flex items-center gap-1 rounded-full border-2 border-card bg-primary px-2 text-xs font-semibold text-primary-foreground tabular-nums shadow-[0_3px_8px_-2px_rgb(0_0_0/0.35)]'
          draggable = { false }
          href = { screenPath(props.design, screen.name) }
          style = {{ height: BUBBLE_PX, left: '50%', top: '50%' }}
          tabIndex = { -1 }
          title = { `${ placed.length } comments` }
          onClick = { handleLinkClick }>
          <MessageSquareIcon aria-hidden className = 'size-3.5' />
          { placed.length }
        </a>
      ) : null }
      { bubbleListJSX }
    </>
  );
};

/** the room a bubble needs on a screen before they are drawn one by one */
const CROWD_PX = 44;

interface BubblesProps {
  screen:        ScreenView;
  boxes:         ReadonlyMap<number, ElementBox>;
  comments:      readonly CommentView[];
  design:        string;
  openComment:   number | undefined;
  /** near the zoom of the moment: it decides which bubbles would touch */
  zoom:          number;
  onTie:         (() => void) | undefined;
  hasAllNumbers: boolean;
}
