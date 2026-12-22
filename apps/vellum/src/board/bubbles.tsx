import { cn } from 'cn';
import { MessageSquareIcon } from 'lucide-react';

import type { BoardView, CommentView } from '../../wire/index.ts';
import { boardPath, commentPath } from '../../wire/index.ts';
import type { ElementBox } from '@/board/frame.ts';
import { spreadPoints } from '@/geometry';
import { handleLinkClick, openInPlace } from '@/nav';

/**
 * A comment's bubble at the top right corner of its element, the same size on
 * screen at every zoom. Bubbles that would cover each other stand side by side.
 */
export const Bubbles = (props: BubblesProps) => {
  const { board, zoom } = props;
  const inside = (value: number, size: number) =>
    Math.min(size, Math.max(0, value));
  const placed = props.comments.filter(({ number }) => props.boxes.has(number));
  // zoomed far out they would lie over the boards around: one mark says how many
  const isCrowd =
    placed.length > 1 &&
    placed.length * CROWD_PX ** 2 > board.w * zoom * board.h * zoom;
  const isShown = (number: number) => !isCrowd || number === props.openComment;
  const shown = placed.flatMap((comment) => {
    const box = props.boxes.get(comment.number);

    return box && isShown(comment.number)
      ? [
          {
            comment,
            corner: {
              x: inside(box.x + box.w, board.w) * zoom,
              y: inside(box.y, board.h) * zoom,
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
    const isOpen = comment.number === props.openComment;

    return (
      <a
        key = { comment.number }
        aria-current = { isOpen ? 'true' : undefined }
        aria-label = { `comment ${ comment.number }: ${ comment.words[ 0 ]?.text }` }
        data-bubble = { comment.number }
        draggable = { false }
        href = { commentPath(props.job, comment.number) }
        // the list beside the boards holds the same comments, one Tab stop each
        tabIndex = { -1 }
        title = { comment.words[ 0 ]?.text }
        className = { cn(
          'loupe-bubble absolute grid place-items-center rounded-full rounded-bl-[3px] border-2 text-xs font-semibold tabular-nums shadow-[0_3px_8px_-2px_rgb(0_0_0/0.35)] transition-colors',
          isOpen ? 'z-11 border-card bg-(--ring-line) text-white' : 'z-10',
          !isOpen &&
            (comment.turn === 'dima'
              ? 'border-card bg-primary text-primary-foreground'
              : 'border-primary/60 bg-card text-foreground'),
        ) }
        style = {{
          height: BUBBLE_PX,
          left:   `calc(${ corner.x / zoom }px + ${ spot.x - corner.x }px / var(--zoom, 1))`,
          top:    `calc(${ corner.y / zoom }px + ${ spot.y - corner.y }px / var(--zoom, 1))`,
          width:  BUBBLE_PX,
        }}
        onClick = { openInPlace }>
        { comment.number }
      </a>
    );
  });

  return (
    <>
      { isCrowd ? (
        <a
          aria-label = { `${ placed.length } comments on ${ board.title }` }
          className = 'loupe-crowd absolute z-10 flex items-center gap-1 rounded-full border-2 border-card bg-primary px-2 text-xs font-semibold text-primary-foreground tabular-nums shadow-[0_3px_8px_-2px_rgb(0_0_0/0.35)]'
          draggable = { false }
          href = { boardPath(props.job, board.name) }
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

const BUBBLE_PX = 26;
/** the room a bubble needs on a board before they are drawn one by one */
const CROWD_PX = 44;

interface BubblesProps {
  board:       BoardView;
  boxes:       ReadonlyMap<number, ElementBox>;
  comments:    readonly CommentView[];
  job:         string;
  openComment: number | undefined;
  /** near the zoom of the moment: it decides which bubbles would touch */
  zoom:        number;
}
