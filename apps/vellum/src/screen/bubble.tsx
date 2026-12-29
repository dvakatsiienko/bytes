import type { CSSProperties } from 'react';
import { cn } from 'cn';

import type { CommentView } from '../../wire/index.ts';
import { commentPath } from '../../wire/index.ts';
import { dropFocus, isPlain, openInPlace } from '@/nav';
import { plainWords } from '@/words';

/** one comment as a mark beside what it is about, the same size in the window at every zoom; what holds it says the zoom, as `--zoom` */
export const Bubble = (props: BubbleProps) => {
  const { comment, isOpen } = props;
  const [ first ] = comment.words;
  const tie = isOpen ? props.onTie : undefined;

  return (
    <a
      aria-current = { isOpen ? 'true' : undefined }
      aria-label = { `comment ${ comment.number }: ${ plainWords(first?.text ?? '') }` }
      data-bubble = { comment.number }
      draggable = { false }
      href = { commentPath(props.home, comment.number) }
      style = {{ ...props.style, height: BUBBLE_PX, width: BUBBLE_PX }}
      // the list beside it holds the same comments, one Tab stop each
      tabIndex = { -1 }
      title = { tie ? 'the line: show, hide' : plainWords(first?.text ?? '') }
      className = { cn(
        'lens-bubble absolute grid place-items-center rounded-full rounded-bl-[3px] border-2 text-xs font-semibold tabular-nums shadow-[0_3px_8px_-2px_rgb(0_0_0/0.35)] transition-colors',
        isOpen ? 'z-11 border-card bg-(--ring-line) text-white' : 'z-10',
        !isOpen &&
          (comment.turn === 'dima'
            ? 'border-card bg-primary text-primary-foreground'
            : 'border-primary/60 bg-card text-foreground'),
      ) }
      // a pointer click lets go of the focus, so the next Enter goes to the line in the list
      onClick = { (event) => {
        if (tie && isPlain(event)) {
          event.preventDefault();
          tie();
        } else openInPlace(event);
        dropFocus(event);
      } }>
      { comment.number }
    </a>
  );
};

export const BUBBLE_PX = 26;

interface BubbleProps {
  comment: CommentView;
  /** the design, or the home of a blueprint */
  home:    string;
  isOpen:  boolean;
  /** a press on the open one: its line and outline, off or on */
  onTie?:  (() => void) | undefined;
  style:   CSSProperties;
}
