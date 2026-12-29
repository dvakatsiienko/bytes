import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from 'cn';
import { KeepScale, Virtualize } from 'react-zoom-pan-pinch';

import type {
  Address,
  CommentView,
  ElementBox,
  ScreenView,
} from '../../wire/index.ts';
import { NEAR_MARGIN } from '@/geometry';
import { spokenOf } from '@/keys';
import { MiddleCut } from '@/middle-cut';
import { isTyping } from '@/nav';
import type { BubbleSpot } from '@/screen/bubble-spots.ts';
import { Bubbles } from '@/screen/bubbles';
import { useScreenFrame } from '@/screen/frame.ts';
import { MOVED_EVENT, RING_MOVED_EVENT } from '@/screen/moved.ts';

/**
 * One screen at its canvas place. It is a live frame only while it is in view
 * or one ring of neighbours out (`Virtualize`); further out it is a titled
 * placeholder. tldraw's embed recipe: the frame takes no pointer until the
 * screen is clicked, so a drag over it pans the surface.
 */
export const Screen = (props: ScreenProps) => {
  // state, not a ref: the frame mounts only once Virtualize shows it, and what listens to it must follow
  const [ frame, setFrame ] = useState<HTMLIFrameElement | null>(null);
  const isStill = useReducedMotion() === true;
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const src = `${ props.files }${ encodeURIComponent(props.screen.file) }?rev=${ props.screen.rev }`;
  const {
    boxes,
    drawn,
    elementAt,
    pin: pinRect,
  } = useScreenFrame(frame, {
    isLive:  props.isLive,
    marks:   props.comments,
    onLeave: () => props.onLive(null),
    pinId:   props.pinId,
    src,
  });
  const [ hovered, setHovered ] = useState<ElementBox | null>(null);
  const openBox =
    props.openComment === undefined ? undefined : boxes.get(props.openComment);
  const outlined = props.isTied ? openBox : undefined;
  const ring = pinRect ?? outlined;
  // what a click would take; what he writes on keeps a ring of its own until he is done with the words
  const pointed = props.isPointing ? hovered : null;

  // the box of the one before is still here for a moment after another decision opened
  const pinTarget = pinRect?.id === props.pinId ? pinRect : undefined;
  const target = props.pinId ? pinTarget : openBox;
  const tellTarget = useEffectEvent(props.onTarget);
  useEffect(() => {
    if (target) tellTarget(props.pinId ?? String(props.openComment), target);
  }, [ props.openComment, props.pinId, target ]);

  // the line from the panel ends on the ring
  useEffect(() => {
    window.dispatchEvent(new Event(RING_MOVED_EVENT));
  }, [ ring ]);
  const hasRing = !!ring;
  useEffect(() => {
    window.dispatchEvent(new Event(MOVED_EVENT));
  }, [ hasRing ]);

  const tellBoxes = useEffectEvent(props.onBoxes);
  const { file } = props.screen;
  useEffect(() => tellBoxes(file, boxes), [ boxes, file ]);

  const tellDrawn = useEffectEvent(props.onDrawn);
  useEffect(() => {
    if (drawn.size > 0) tellDrawn(drawn);
  }, [ drawn ]);

  /** where the pointer is, in the screen's own px; a key's click has no place, so it means the middle */
  const spotAt = (event: MouseEvent<HTMLElement>) => {
    const cover = event.currentTarget.getBoundingClientRect();
    const scale = cover.width / props.screen.w;
    const isKey = event.type === 'click' && event.detail === 0;
    const x = isKey ? props.screen.w / 2 : (event.clientX - cover.left) / scale;
    const y = isKey ? props.screen.h / 2 : (event.clientY - cover.top) / scale;

    return { at: { x, y }, scale };
  };
  /** the screen is asked for one spot at a time, and then for the last one he came to meanwhile */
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
    // a slow screen answers after he pressed elsewhere, ended it or began to write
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
      screen: props.screen.file,
      box,
      isLeft: clientX > innerWidth / 2,
      isUp,
    });
  };
  const width = props.screen.w * props.zoom;

  return (
    <div
      className = { props.isLive ? 'lens-screen-live absolute' : 'absolute' }
      data-screen = { props.screen.name }
      id = { `screen-${ props.screen.name }` }
      style = {{
        height: props.screen.h,
        left:   props.left,
        top:    props.top,
        width:  props.screen.w,
      }}>
      <KeepScale
        className = 'pointer-events-none absolute bottom-full left-0 pb-1.5'
        // the title keeps its size in the window but never runs wider than its screen, so zoomed out they never overlap
        style = {{
          transformOrigin: 'bottom left',
          width:           `calc(${ props.screen.w }px * var(--zoom, 1) - ${ TITLE_GAP_PX }px)`,
        }}>
        <span
          data-title
          className = 'flex w-fit max-w-full items-center gap-1.5 text-sm font-medium text-desk-ink'>
          { /* too narrow for any word of it: the screen's hover says it */ }
          <MiddleCut
            className = { width < WORD_PX ? 'invisible' : undefined }
            short = {
              width < props.screen.title.length * LETTER_PX &&
              props.shortTitle !== props.screen.title
                ? props.shortTitle
                : undefined
            }>
            { props.screen.title }
          </MiddleCut>
          { props.screen.change ? (
            <span
              data-change = { props.screen.change }
              title = { `${ props.screen.change } since the last round` }
              className = { cn(
                'shrink-0 bg-desk-ink',
                width < CHIP_PX
                  ? 'size-1.5 rounded-full'
                  : 'rounded-[4px] px-1.5 text-xs/4.5 text-background',
              ) }>
              <span className = { width < CHIP_PX ? 'sr-only' : undefined }>
                { props.screen.change }
              </span>
            </span>
          ) : null }
        </span>
      </KeepScale>
      <Virtualize
        className = 'lens-sheet absolute inset-0 bg-card'
        height = { props.screen.h }
        margin = { NEAR_MARGIN }
        width = { props.screen.w }
        x = { props.left }
        y = { props.top }
        placeholder = {
          <div
            data-placeholder
            className = 'lens-sheet absolute inset-0 grid place-items-center bg-card/60'>
            <KeepScale>
              <span className = 'text-sm text-desk-ink'>
                { props.screen.title }
              </span>
            </KeepScale>
          </div>
        }>
        <iframe
          key = { props.screen.rev }
          ref = { setFrame }
          className = 'block border-0'
          height = { props.screen.h }
          // a cover screen is a picture: nothing inside it takes Tab or a click until it is live
          inert = { !props.isLive }
          // it keeps the lock wherever its script leads it (ADR-0007)
          sandbox = 'allow-scripts'
          src = { src }
          style = {{ pointerEvents: props.isLive ? 'auto' : 'none' }}
          // out of the tab order until it is live: the screen behind the glass takes no keys
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex = { props.isLive ? 0 : -1 }
          title = { props.screen.title }
          width = { props.screen.w }
        />
        { pinRect ? (
          <Ring
            box = { pinRect }
            isStill = { isStill }
            name = { props.pinId ?? String(props.openComment) }
          />
        ) : outlined ? (
          <Corners box = { outlined } name = { String(props.openComment) } />
        ) : null }
        { props.line ? (
          <Ring isStill box = { props.line.box } name = 'writing' />
        ) : null }
        { pointed ? <Ring isStill box = { pointed } name = 'pointed' /> : null }
      </Virtualize>
      { props.isLive ? null : (
        <button
          className = 'absolute inset-0 cursor-grab bg-transparent transition-colors outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing'
          title = { props.isPointing ? undefined : props.screen.title }
          type = 'button'
          aria-label = {
            props.isPointing
              ? `comment on ${ props.screen.title }`
              : `use ${ props.screen.title } to hover and play; ${ spokenOf('back') } returns to panning`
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
              props.onLive(props.screen.name);

              return;
            }
            void pressAt(event);
          } }
          // Tab onto a screen half under the panel brings it into the window; a pointer press is not a reveal
          onFocus = { (event) => {
            if (event.currentTarget.matches(':focus-visible'))
              props.onReveal(props.screen.name);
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
        comments = { props.comments }
        design = { props.design }
        openComment = { props.openComment }
        spots = { props.spots }
        onTie = { props.onTie }
      />
      { props.line ? (
        // it only keeps a press beside the words from leaving them; nothing here is a control
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className = { `lens-line absolute z-20 ${ props.line.isUp ? 'pb-2' : 'pt-2' }` }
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
          // a press in the line is no press on the screens, which would leave it
          onPointerDown = { (event) => event.stopPropagation() }>
          { props.line.node }
        </div>
      ) : null }
    </div>
  );
};

/** the outline of what a comment is about: its corners alone, so nothing lies over it */
const Corners = (props: { box: ElementBox; name: string }) => {
  const { h, w, x, y } = props.box;

  return (
    <div
      className = 'lens-tie pointer-events-none absolute'
      data-ring = { props.name }
      style = {{ height: h, left: x, top: y, width: w }}>
      { CORNERS.map(([ left, top, turn ]) => {
        return (
          <svg
            key = { turn }
            aria-hidden
            className = 'lens-corner'
            style = {{ '--turn': `${ turn }deg`, left, top } as CSSProperties}>
            <path className = 'lens-edge-dark' d = { CORNER } />
            <path className = 'lens-edge-light' d = { CORNER } />
            <path className = 'lens-leader' d = { CORNER } />
          </svg>
        );
      }) }
    </div>
  );
};
/** as the top left one: the others are turned */
const CORNER = 'M3 14V6a3 3 0 0 1 3 -3H14';
const CORNERS = [
  [ '0%', '0%', 0 ],
  [ '100%', '0%', 90 ],
  [ '100%', '100%', 180 ],
  [ '0%', '100%', 270 ],
] as const;

const Ring = (props: { box: ElementBox; isStill: boolean; name: string }) => {
  const { box } = props;

  return (
    <motion.div
      animate = {{ opacity: 1 }}
      className = 'lens-ring pointer-events-none absolute'
      data-ring = { props.name }
      initial = {{ opacity: 0 }}
      transition = {{ duration: props.isStill ? 0 : 0.16 }}
      style = {{
        // the ring ends 5 window px off the pin, so its corner is the pin's corner plus that gap
        borderRadius: `calc(${ box.radius }px + 5px / var(--zoom, 1))`,
        height:       box.h,
        left:         box.x,
        top:          box.y,
        width:        box.w,
      }}
    />
  );
};

/** the presses on all screens: the last one is the one he means */
let pressCount = 0;

/** between one name and the next, in window px */
const TITLE_GAP_PX = 8;
/** a letter of a name, about */
const LETTER_PX = 7.5;
/** room for a short word */
const WORD_PX = 40;

/** a screen narrower than this in the window has room for a dot, not for the word */
const CHIP_PX = 200;

/** how far from the press the line may open, in window px */
const LINE_NEAR_PX = 48;

interface ScreenProps {
  screen:      ScreenView;
  /** the ones to show on this screen */
  comments:    readonly CommentView[];
  /** where the design's screens are served */
  files:       string;
  isLive:      boolean;
  /** a click means «comment on this», not «play» */
  isPointing:  boolean;
  /** the open comment has its line and outline */
  isTied:      boolean;
  /** its name, for the links of its comments */
  design:      string;
  left:        number;
  /** where he is writing a new comment, and its line */
  line:        (Spot & { node: ReactNode }) | undefined;
  /** where the elements of its comments are, by the numbers */
  onBoxes:     (screen: string, boxes: ReadonlyMap<number, ElementBox>) => void;
  /** which comments the drawn screen has the element of */
  onDrawn:     (drawn: ReadonlyMap<number, boolean>) => void;
  /** a screen name makes it live, null makes every screen a cover again */
  onLive:      (screen: string | null) => void;
  /** keyboard focus landed on the screen's cover */
  onReveal:    (screen: string) => void;
  onSpot:      (spot: Spot) => void;
  /** a press on the number of the open comment */
  onTie:       (() => void) | undefined;
  /** where the open decision's pin or the open comment's element is, in the screen's own px, each time that changes */
  onTarget:    (key: string, box: ElementBox) => void;
  openComment: number | undefined;
  /** the open decision's pin on this screen, ringed */
  pinId:       string | undefined;
  /** what tells its title from the others', for a screen too narrow for all of it */
  shortTitle:  string | undefined;
  /** where the bubbles stand, of all screens */
  spots:       ReadonlyMap<number, BubbleSpot>;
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
  /** where the line opens, in the screen's own px */
  at:      { x: number; y: number };
  /** the screen's file */
  screen:  string;
  box:     ElementBox;
  /** which way the line opens, so it stays in the window */
  isLeft:  boolean;
  isUp:    boolean;
}
