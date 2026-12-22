import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { KeepScale, Virtualize } from 'react-zoom-pan-pinch';

import type { BoardView } from '../../wire/index.ts';
import { boardFiles } from '../../wire/index.ts';
import { useBoardFrame, useElementBox } from '@/board/frame.ts';
import { NEAR_MARGIN } from '@/geometry';

/**
 * One board at its canvas place. It is a live frame only while it is in view
 * or one ring of neighbours out (`Virtualize`); further out it is a titled
 * placeholder. tldraw's embed recipe: the frame takes no pointer until the
 * board is clicked, so a drag over it pans the surface.
 */
export const Board = (props: BoardProps) => {
  // state, not a ref: the frame mounts only once Virtualize shows it, and what listens to it must follow
  const [ frame, setFrame ] = useState<HTMLIFrameElement | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const pinRect = useElementBox(frame, props.pinId);
  const home = boardFiles(props.job);
  const src = `${ home }${ encodeURIComponent(props.board.file) }?rev=${ props.board.rev }`;

  useBoardFrame(frame, {
    home,
    isLive:   props.isLive,
    onEscape: () => props.onLive(null),
    src,
  });

  return (
    <div
      className = { props.isLive ? 'loupe-board-live absolute' : 'absolute' }
      data-board = { props.board.name }
      id = { `board-${ props.board.name }` }
      style = {{
        height: props.board.h,
        left:   props.left,
        top:    props.top,
        width:  props.board.w,
      }}>
      <KeepScale
        className = 'pointer-events-none absolute bottom-full left-0 pb-1.5'
        // the title keeps its screen size but never runs wider than its board, so zoomed out they never overlap
        style = {{
          transformOrigin: 'bottom left',
          width:           `calc(${ props.board.w }px * var(--zoom, 1))`,
        }}>
        <span
          className = 'block truncate text-sm font-medium text-desk-ink'
          title = { props.board.title }>
          { props.board.title }
        </span>
      </KeepScale>
      <Virtualize
        className = 'absolute inset-0 bg-background shadow-sm'
        height = { props.board.h }
        margin = { NEAR_MARGIN }
        width = { props.board.w }
        x = { props.left }
        y = { props.top }
        placeholder = {
          <div
            data-placeholder
            className = 'absolute inset-0 grid place-items-center bg-background/60 shadow-sm'>
            <KeepScale>
              <span className = 'text-sm text-desk-ink'>{ props.board.title }</span>
            </KeepScale>
          </div>
        }>
        <iframe
          key = { props.board.rev }
          ref = { setFrame }
          className = 'block border-0'
          height = { props.board.h }
          // a cover board is a picture: nothing inside it takes Tab or a click until it is live
          inert = { !props.isLive }
          // same-origin on purpose: the loupe reads the board's document to place the ring
          sandbox = 'allow-scripts allow-same-origin'
          src = { src }
          style = {{ pointerEvents: props.isLive ? 'auto' : 'none' }}
          // out of the tab order until it is live: the board behind the glass takes no keys
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex = { props.isLive ? 0 : -1 }
          title = { props.board.title }
          width = { props.board.w }
        />
        { pinRect ? (
          <motion.div
            animate = {{ opacity: 1 }}
            className = 'loupe-ring pointer-events-none absolute'
            data-ring = { props.pinId }
            initial = {{ opacity: 0 }}
            transition = {{ duration: 0.25 }}
            style = {{
              // the ring stands 2 screen px off the pin, so its corner is the pin's corner plus that gap
              borderRadius: `calc(${ pinRect.radius }px + 2px / var(--zoom, 1))`,
              height:       pinRect.h,
              left:         pinRect.x,
              top:          pinRect.y,
              width:        pinRect.w,
            }}
          />
        ) : null }
      </Virtualize>
      { props.isLive ? null : (
        <button
          aria-label = { `use ${ props.board.title } — hover and play; Esc returns to panning` }
          className = 'absolute inset-0 cursor-grab bg-transparent transition-colors outline-none hover:bg-loupe/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing'
          title = { props.board.title }
          type = 'button'
          // a press that moves is a pan, never a click
          onClick = { (event) => {
            const start = downAt.current;
            if (
              start &&
              Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
            )
              return;
            props.onLive(props.board.name);
          } }
          // Tab onto a board half under the panel brings it on screen; a pointer press is not a reveal
          onFocus = { (event) => {
            if (event.currentTarget.matches(':focus-visible'))
              props.onReveal(props.board.name);
          } }
          onPointerDown = { (event) => {
            downAt.current = { x: event.clientX, y: event.clientY };
          } }
        />
      ) }
    </div>
  );
};

interface BoardProps {
  board:    BoardView;
  isLive:   boolean;
  /** the job's name: its boards are served under it */
  job:      string;
  left:     number;
  /** a board name makes it live, null makes every board a cover again */
  onLive:   (board: string | null) => void;
  /** keyboard focus landed on the board's cover */
  onReveal: (board: string) => void;
  /** the open ask's pin on this board, ringed */
  pinId:    string | undefined;
  top:      number;
}
