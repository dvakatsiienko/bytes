import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from 'cn';
import { KeepScale, Virtualize } from 'react-zoom-pan-pinch';

import type {
  Address,
  BoardView,
  CommentView,
  ElementBox,
} from '../../wire/index.ts';
import { Bubbles } from '@/board/bubbles';
import { useBoardFrame } from '@/board/frame.ts';
import { MOVED_EVENT } from '@/board/moved.ts';
import { NEAR_MARGIN } from '@/geometry';
import { MiddleCut } from '@/middle-cut';
import { isTyping } from '@/nav';

/**
 * One board at its canvas place. It is a live frame only while it is in view
 * or one ring of neighbours out (`Virtualize`); further out it is a titled
 * placeholder. tldraw's embed recipe: the frame takes no pointer until the
 * board is clicked, so a drag over it pans the surface.
 */
export const Board = (props: BoardProps) => {
  // state, not a ref: the frame mounts only once Virtualize shows it, and what listens to it must follow
  const [ frame, setFrame ] = useState<HTMLIFrameElement | null>(null);
  const isStill = useReducedMotion() === true;
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const src = `${ props.files }${ encodeURIComponent(props.board.file) }?rev=${ props.board.rev }`;
  const {
    boxes,
    drawn,
    elementAt,
    pin: pinRect,
  } = useBoardFrame(frame, {
    isLive:   props.isLive,
    marks:    props.comments,
    onEscape: () => props.onLive(null),
    pinId:    props.pinId,
    src,
  });
  const [ hovered, setHovered ] = useState<ElementBox | null>(null);
  const openBox =
    props.openComment === undefined ? undefined : boxes.get(props.openComment);
  const ring = pinRect ?? openBox;
  // what a click would take; what he writes on keeps a ring of its own until he is done with the words
  const pointed = props.isPointing ? hovered : null;

  // the box of the one before is still here for a moment after another ask opened
  const pinTarget = pinRect?.id === props.pinId ? pinRect : undefined;
  const target = props.pinId ? pinTarget : openBox;
  const tellTarget = useEffectEvent(props.onTarget);
  useEffect(() => {
    if (target) tellTarget(props.pinId ?? String(props.openComment), target);
  }, [ props.openComment, props.pinId, target ]);

  // the line from the panel ends on the ring
  useEffect(() => {
    window.dispatchEvent(new Event(MOVED_EVENT));
  }, [ ring ]);

  const tellDrawn = useEffectEvent(props.onDrawn);
  useEffect(() => {
    if (drawn.size > 0) tellDrawn(drawn);
  }, [ drawn ]);

  /** where the pointer is, in board px; a key's click has no place, so it means the middle */
  const spotAt = (event: MouseEvent<HTMLElement>) => {
    const cover = event.currentTarget.getBoundingClientRect();
    const scale = cover.width / props.board.w;
    const isKey = event.type === 'click' && event.detail === 0;
    const x = isKey ? props.board.w / 2 : (event.clientX - cover.left) / scale;
    const y = isKey ? props.board.h / 2 : (event.clientY - cover.top) / scale;

    return { at: { x, y }, scale };
  };
  /** the board is asked for one spot at a time, and then for the last one he came to meanwhile */
  const hoverRef = useRef<Hover>({ isAsked: false });
  const hoverAt = async (x: number, y: number) => {
    const { current } = hoverRef;
    current.at = { x, y };
    if (current.isAsked) return;
    current.isAsked = true;

    while (current.at) {
      const { at } = current;
      const element = await elementAt(at.x, at.y, false);
      // he left it meanwhile
      if (!current.at) break;
      setHovered(element?.box ?? null);
      if (current.at === at) current.at = undefined;
    }
    current.isAsked = false;
  };
  const isPointingRef = useRef(false);
  useEffect(() => {
    isPointingRef.current = props.isPointing;
  }, [ props.isPointing ]);
  const pressAt = async (event: MouseEvent<HTMLElement>) => {
    const { at, scale } = spotAt(event);
    const { clientX, clientY } = event;
    const isUp = clientY > innerHeight / 2;
    const near = LINE_NEAR_PX / scale;
    pressCount += 1;
    const press = pressCount;
    const element = await elementAt(at.x, at.y, true);
    // a slow board answers after he pressed elsewhere, ended it or began to write
    if (
      !element?.address ||
      press !== pressCount ||
      !isPointingRef.current ||
      isTyping(document.activeElement)
    )
      return;
    const { address, box } = element;
    props.onSpot({
      address,
      // beside the element, so its words stay in sight; a tall one has it near the press
      at: {
        x: at.x,
        y: isUp
          ? Math.min(at.y, Math.max(box.y, at.y - near))
          : Math.max(at.y, Math.min(box.y + box.h, at.y + near)),
      },
      board:  props.board.file,
      box,
      isLeft: clientX > innerWidth / 2,
      isUp,
    });
  };
  const width = props.board.w * props.zoom;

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
          width:           `calc(${ props.board.w }px * var(--zoom, 1) - ${ TITLE_GAP_PX }px)`,
        }}>
        <span
          data-title
          className = 'flex w-fit max-w-full items-center gap-1.5 text-sm font-medium text-desk-ink'>
          { /* too narrow for any word of it: the board's hover says it */ }
          <MiddleCut
            className = { width < WORD_PX ? 'invisible' : undefined }
            short = {
              width < props.board.title.length * LETTER_PX &&
              props.shortTitle !== props.board.title
                ? props.shortTitle
                : undefined
            }>
            { props.board.title }
          </MiddleCut>
          { props.board.change ? (
            <span
              data-change = { props.board.change }
              title = { `${ props.board.change } since the last round` }
              className = { cn(
                'shrink-0 bg-desk-ink',
                width < CHIP_PX
                  ? 'size-1.5 rounded-full'
                  : 'rounded-[4px] px-1.5 text-xs/4.5 text-background',
              ) }>
              <span className = { width < CHIP_PX ? 'sr-only' : undefined }>
                { props.board.change }
              </span>
            </span>
          ) : null }
        </span>
      </KeepScale>
      <Virtualize
        className = 'loupe-sheet absolute inset-0 bg-card'
        height = { props.board.h }
        margin = { NEAR_MARGIN }
        width = { props.board.w }
        x = { props.left }
        y = { props.top }
        placeholder = {
          <div
            data-placeholder
            className = 'loupe-sheet absolute inset-0 grid place-items-center bg-card/60'>
            <KeepScale>
              <span className = 'text-sm text-desk-ink'>{ props.board.title }</span>
            </KeepScale>
          </div>
        }>
        { /* a server older than this page has no address for it */ }
        { props.files === '' ? null : (
          <iframe
            key = { props.board.rev }
            ref = { setFrame }
            className = 'block border-0'
            height = { props.board.h }
            // a cover board is a picture: nothing inside it takes Tab or a click until it is live
            inert = { !props.isLive }
            // it keeps the lock wherever its script leads it (ADR-0007)
            sandbox = 'allow-scripts'
            src = { src }
            style = {{ pointerEvents: props.isLive ? 'auto' : 'none' }}
            // out of the tab order until it is live: the board behind the glass takes no keys
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex = { props.isLive ? 0 : -1 }
            title = { props.board.title }
            width = { props.board.w }
          />
        ) }
        { ring ? (
          <Ring
            box = { ring }
            isStill = { isStill }
            name = { props.pinId ?? String(props.openComment) }
          />
        ) : null }
        { props.line ? (
          <Ring isStill box = { props.line.box } name = 'writing' />
        ) : null }
        { pointed ? <Ring isStill box = { pointed } name = 'pointed' /> : null }
      </Virtualize>
      { props.isLive ? null : (
        <button
          className = 'absolute inset-0 cursor-grab bg-transparent transition-colors outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing'
          title = { props.isPointing ? undefined : props.board.title }
          type = 'button'
          aria-label = {
            props.isPointing
              ? `comment on ${ props.board.title }`
              : `use ${ props.board.title } to hover and play; Esc returns to panning`
          }
          // a press that moves is a pan, never a click
          onClick = { (event) => {
            const start = downAt.current;
            if (
              start &&
              Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
            )
              return;
            if (!props.isPointing) {
              props.onLive(props.board.name);

              return;
            }
            void pressAt(event);
          } }
          // Tab onto a board half under the panel brings it on screen; a pointer press is not a reveal
          onFocus = { (event) => {
            if (event.currentTarget.matches(':focus-visible'))
              props.onReveal(props.board.name);
          } }
          onPointerDown = { (event) => {
            downAt.current = { x: event.clientX, y: event.clientY };
          } }
          onPointerLeave = { () => {
            hoverRef.current.at = undefined;
            setHovered(null);
          } }
          onPointerMove = { (event) => {
            if (!props.isPointing) return;
            const { at } = spotAt(event);
            void hoverAt(at.x, at.y);
          } }
        />
      ) }
      <Bubbles
        board = { props.board }
        boxes = { boxes }
        comments = { props.comments }
        job = { props.job }
        openComment = { props.openComment }
        zoom = { props.zoom }
      />
      { props.line ? (
        // it only keeps a press beside the words from leaving them; nothing here is a control
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className = { `loupe-line absolute z-20 ${ props.line.isUp ? 'pb-2' : 'pt-2' }` }
          style = {{
            left:            props.line.at.x,
            top:             props.line.at.y,
            transform:       `scale(calc(1 / var(--zoom, 1))) translate(${ props.line.isLeft ? '-100%' : '0' }, ${ props.line.isUp ? '-100%' : '0' })`,
            transformOrigin: 'top left',
          }}
          // and one beside the words does not leave them
          onMouseDown = { (event) => {
            if (!(event.target instanceof HTMLTextAreaElement))
              event.preventDefault();
          } }
          // a press in the line is no press on the boards, which would leave it
          onPointerDown = { (event) => event.stopPropagation() }>
          { props.line.node }
        </div>
      ) : null }
    </div>
  );
};

const Ring = (props: { box: ElementBox; isStill: boolean; name: string }) => {
  const { box } = props;

  return (
    <motion.div
      animate = {{ opacity: 1 }}
      className = 'loupe-ring pointer-events-none absolute'
      data-ring = { props.name }
      initial = {{ opacity: 0 }}
      transition = {{ duration: props.isStill ? 0 : 0.16 }}
      style = {{
        // the ring ends 5 screen px off the pin, so its corner is the pin's corner plus that gap
        borderRadius: `calc(${ box.radius }px + 5px / var(--zoom, 1))`,
        height:       box.h,
        left:         box.x,
        top:          box.y,
        width:        box.w,
      }}
    />
  );
};

/** the presses on all boards: the last one is the one he means */
let pressCount = 0;

/** between one name and the next, in screen px */
const TITLE_GAP_PX = 8;
/** a letter of a name, about */
const LETTER_PX = 7.5;
/** room for a short word */
const WORD_PX = 40;

/** a board narrower than this on screen has room for a dot, not for the word */
const CHIP_PX = 200;

/** how far from the press the line may open, in screen px */
const LINE_NEAR_PX = 48;

interface BoardProps {
  board:       BoardView;
  /** the ones to show on this board */
  comments:    readonly CommentView[];
  /** where the job's boards are served */
  files:       string;
  isLive:      boolean;
  /** a click means «comment on this», not «play» */
  isPointing:  boolean;
  /** its name, for the links of its comments */
  job:         string;
  left:        number;
  /** where he is writing a new comment, and its line */
  line:        (Spot & { node: ReactNode }) | undefined;
  /** which comments the drawn board has the element of */
  onDrawn:     (drawn: ReadonlyMap<number, boolean>) => void;
  /** a board name makes it live, null makes every board a cover again */
  onLive:      (board: string | null) => void;
  /** keyboard focus landed on the board's cover */
  onReveal:    (board: string) => void;
  onSpot:      (spot: Spot) => void;
  /** where the open ask's pin or the open comment's element is, in board px, each time that changes */
  onTarget:    (key: string, box: ElementBox) => void;
  openComment: number | undefined;
  /** the open ask's pin on this board, ringed */
  pinId:       string | undefined;
  /** what tells its title from the others', for a board too narrow for all of it */
  shortTitle:  string | undefined;
  top:         number;
  zoom:        number;
}

interface Hover {
  at?:     { x: number; y: number } | undefined;
  isAsked: boolean;
}

/** the element he pointed at for a new comment */
export interface Spot {
  address: Address;
  /** where the line opens, in board px */
  at:      { x: number; y: number };
  /** the board's file */
  board:   string;
  box:     ElementBox;
  /** which way the line opens, so it stays on the screen */
  isLeft:  boolean;
  isUp:    boolean;
}
