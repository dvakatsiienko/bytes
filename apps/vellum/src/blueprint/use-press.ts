import { useEffect, useRef } from 'react';
import type { MouseEvent, PointerEvent, RefObject } from 'react';

import type { Side } from '../../wire/index.ts';
import { isLevel, isPlaced, kindOf } from '../../wire/index.ts';
import type { End } from '@/blueprint/arrow-ends.ts';
import { canHold, isCarried } from '@/blueprint/hand.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import {
  ELSEWHERE,
  idAt,
  isOnVeil,
  KEYS_OF,
  partUnder,
} from '@/blueprint/press.ts';
import type { Press } from '@/blueprint/press.ts';
import type { useDraw } from '@/blueprint/use-draw.ts';
import type { useEnds } from '@/blueprint/use-ends.ts';
import type { useFrame } from '@/blueprint/use-frame.ts';
import { SLOP } from '@/blueprint/use-hand.ts';
import type { useHand } from '@/blueprint/use-hand.ts';
import type { useSeveral } from '@/blueprint/use-several.ts';
import type { Shown, ViewEvent } from '@/blueprint/view.ts';
import type { Tool } from '@/keys';
import { isArrowTool } from '@/keys';
import { leaveLine } from '@/nav';

/** a press of his mouse on a drawing: what it is on as it goes down, and what it means once it comes up */
export const usePress = ({
  askPanel,
  awake,
  closeLevel,
  deskRef,
  ends,
  file,
  frame,
  hand,
  isComing,
  isPanning,
  isPicture,
  letScreenGo,
  open,
  openLevel,
  pen,
  pick,
  pointAt,
  pressOutside,
  reword,
  sayDrag,
  selected,
  several,
  shownNow,
  tell,
  tool,
}: Pressing) => {
  const pressRef = useRef<Press>(undefined);
  const isOpenSection = (id: string) =>
    kindOf(id) === 'section' && (open.has(id) || !isLevel(file.get(id)));
  /** what the first of two quick presses was on */
  const firstRef = useRef<string>(undefined);

  // the library takes a hand that shakes by one px for a drag; its own click never comes then
  const handlePress = (event: PointerEvent) => {
    ends.goTo(undefined);
    const side =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-handle]')?.dataset.handle
        : undefined;
    const end =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-end]')?.dataset.end
        : undefined;
    const isByHandle = side !== undefined || end !== undefined;
    const tip =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-tip]')?.dataset
        : undefined;
    // far out its handles lie over the parts beside it: a press alone means that one
    const under = isByHandle ? partUnder(event) : undefined;
    const isBeside =
      under &&
      (kindOf(under) === 'section'
        ? isLevel(file.get(under)) && !open.has(under)
        : kindOf(under) !== 'arrow');
    const id = isByHandle
      ? isBeside
        ? under
        : selected
      : (tip?.tip ?? idAt(event.target));
    // no move tells of it
    const shown = shownNow();
    if (id !== ELSEWHERE) {
      tell({ is: 'presses' });
      leaveLine();
    }
    const isOnFold =
      event.target instanceof Element &&
      event.target.closest('[data-fold]') !== null;
    const isOnTitle =
      event.target instanceof Element &&
      event.target.closest('.part-section > span, .part-closed') !== null;
    const isOnEdge =
      event.target instanceof Element &&
      event.target.closest('[data-edge]') !== null;
    const isOutside = isOnVeil(event.target);
    const isDrawing =
      tool !== undefined &&
      !tip &&
      !isOutside &&
      id !== ELSEWHERE &&
      (id === undefined || id !== awake) &&
      !isOnFold &&
      event.pointerType !== 'touch' &&
      event.button === 0 &&
      event.isPrimary &&
      !event.ctrlKey;
    if (isDrawing) pen.begin(event);
    const isHeld =
      !!id &&
      !isDrawing &&
      !isComing(id) &&
      !pointAt &&
      !isPicture &&
      !isPanning &&
      // a finger pans, and ⌃ with a press is the browser's menu
      event.pointerType !== 'touch' &&
      event.button === 0 &&
      !event.ctrlKey &&
      !isOnFold &&
      id !== awake &&
      (isByHandle ||
        tip !== undefined ||
        canHold(file, open, id, isOnTitle || isOnEdge));
    if (isHeld && tip) ends.grip(id, tip.tipEnd as End, event);
    else if (isHeld && end) ends.grip(selected ?? id, end as End, event);
    else if (isHeld && side)
      hand.grip(selected ?? id, event, { side: side as Side });
    else if (isHeld && several.ids.includes(id)) {
      const root = several.roots.find((one) =>
        isCarried(file, id, new Set([ one ])),
      );
      const others = several.roots.filter((one) => one !== root);
      several.take();
      hand.grip(root ?? id, event, { others });
    } else if (isHeld) hand.grip(id, event);
    const isFraming =
      tool === undefined &&
      !isHeld &&
      id !== ELSEWHERE &&
      // a part whose number may be another one's yet is in no hand, and no room either
      (id === undefined || kindOf(id) === 'arrow' || isOpenSection(id)) &&
      !pointAt &&
      !isPicture &&
      !isPanning &&
      awake === undefined &&
      !isOnFold &&
      event.pointerType !== 'touch' &&
      event.button === 0 &&
      event.isPrimary &&
      !event.ctrlKey;
    if (isFraming) frame.begin(event);
    // a second finger is a pinch
    pressRef.current =
      event.button === 0 && event.isPrimary
        ? {
            id,
            isDrawing,
            isFraming,
            isHeld,
            isMore: event.shiftKey,
            isOnFold,
            isOnTitle,
            isOutside,
            shown,
            x:      event.clientX,
            y:      event.clientY,
          }
        : undefined;
  };
  /** the library pans with a press of the mouse and lets no words be selected: a part he takes, and a double press on words, it never hears of */
  const handleMouse = (event: MouseEvent) => {
    const press = pressRef.current;
    if (!press || !(event.target instanceof Element)) return;
    // a level the first one opened is another thing too
    const on = `${ press.id } ${ open.has(press.id ?? '') }`;
    if (event.detail < 2) firstRef.current = on;
    press.isStray = event.detail > 1 && firstRef.current !== on;
    press.isDouble = event.detail === 2 && !press.isStray;
    press.isSelecting =
      event.detail > 1 &&
      !press.isStray &&
      !press.isDrawing &&
      !pointAt &&
      event.target.closest('[data-words]') !== null;
    if (press.isSelecting) {
      hand.putBack();
      frame.drop();
    }
    // what is selected would be dragged along as text
    else getSelection()?.removeAllRanges();
    if (press.isSelecting || press.isHeld || press.isDrawing || press.isFraming)
      event.stopPropagation();
  };
  useEffect(() => {
    const desk = deskRef.current;
    const handleSelect = (event: Event) => {
      const press = pressRef.current;
      const isDragging = press?.isHeld || press?.isFraming;
      if ((isDragging && !press?.isSelecting) || press?.isDrawing)
        event.preventDefault();
    };
    desk?.addEventListener('selectstart', handleSelect);

    return () => desk?.removeEventListener('selectstart', handleSelect);
  }, [ deskRef ]);
  const handleRelease = (event: PointerEvent) => {
    const press = pressRef.current;
    pressRef.current = undefined;
    const at = { x: event.clientX, y: event.clientY };
    hand.letGo(at, event.altKey);
    if (ends.letGo(at) || frame.letGo(event)) return;
    if (!press || press.id === ELSEWHERE) return;
    const far = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    const isWords =
      press.id !== undefined &&
      !press.isOnFold &&
      (KEYS_OF[ kindOf(press.id) ] === 'words' ||
        (press.isOnTitle && isOpenSection(press.id)));
    /** a double press in the room of a section means its title */
    const hasWords =
      isWords ||
      (press.id !== undefined && !press.isOnFold && isOpenSection(press.id));
    const isScreen = press.id !== undefined && kindOf(press.id) === 'screen';
    if (press.isDrawing) {
      if (far >= SLOP) return pen.letGo(event);
      const isRewording = press.isDouble
        ? hasWords
        : tool === 'text' && isWords;
      // the first of the two may have drawn one here
      const isSecond = press.isStray || press.isDouble;
      const isTaken = tool === 'text' ? isScreen : hasWords || isScreen;
      if (!isRewording && !isSecond && (!isTaken || isArrowTool(tool)))
        return pen.letGo(event);
      if (isRewording) {
        pen.leave();
        reword(press.id);
      } else {
        // an arrow the first one began goes on
        pen.drop();
        if (!isSecond) sayDrag(hasWords);
      }

      return;
    }
    if (far >= SLOP) return;
    tell({ is: 'clicks', shown: press.shown });
    if (press.isStray) return;
    if (!pointAt) {
      if (awake !== undefined && press.id === awake) return;
      if (press.isOutside && awake === undefined) return pressOutside(at);
      if (press.isMore && awake === undefined && !press.isOnFold) {
        // an arrow goes with its ends, and beside all parts he lets go of none by a slip
        if (press.id !== undefined && isPlaced(file.get(press.id)))
          several.toggle(press.id);

        return;
      }
      if (press.isDouble && hasWords) {
        getSelection()?.removeAllRanges();

        return reword(press.id);
      }
      if (press.isOnFold && press.id !== undefined) {
        // the level first: it is no way back to the whole while a screen runs, so his pick stays
        const left = closeLevel(press.id);
        if (awake !== undefined) letScreenGo(left);

        return;
      }
      if (awake !== undefined) {
        letScreenGo();
        // beside it is no part: he only leaves the screen
        if (press.id === undefined) return;
      }
      if (
        press.id !== undefined &&
        isLevel(file.get(press.id)) &&
        !open.has(press.id)
      )
        openLevel(press.id);
      // the first press is for reading what it says or holds
      else if (press.id !== undefined && press.id === selected)
        askPanel(press.id);

      return pick(press.id);
    }
    if (press.isOutside)
      return awake === undefined ? pressOutside(at) : letScreenGo();
    pointAt(press);
  };

  return { handleMouse, handlePress, handleRelease };
};

type Levels = ReadonlySet<string>;

interface Pressing {
  /** he pressed the picked part once more */
  askPanel:     (id: string) => void;
  /** the screen that runs */
  awake:        string | undefined;
  closeLevel:   (id: string) => Levels;
  deskRef:      RefObject<HTMLElement | null>;
  ends:         ReturnType<typeof useEnds>;
  file:         Parts;
  frame:        ReturnType<typeof useFrame>;
  hand:         ReturnType<typeof useHand>;
  isComing:     (id: string | undefined) => boolean;
  /** the hand is on: a drag moves the view, wherever it begins */
  isPanning:    boolean;
  isPicture:    boolean;
  letScreenGo:  (levels?: Levels) => void;
  open:         Levels;
  openLevel:    (id: string) => void;
  pen:          ReturnType<typeof useDraw>;
  pick:         (id: string | undefined) => void;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  pointAt:      ((press: NonNullable<Press>) => void) | undefined;
  /** a press beside the open level */
  pressOutside: (at: Point) => void;
  reword:       (id: string | undefined) => void;
  /** a press alone on a part draws nothing over it */
  sayDrag:      (hasWords: boolean) => void;
  selected:     string | undefined;
  several: Pick<
    ReturnType<typeof useSeveral>,
    'ids' | 'roots' | 'take' | 'toggle'
  >;
  /** what he looks at, before this press */
  shownNow: () => Shown;
  tell:     (event: ViewEvent) => void;
  tool:     Tool | undefined;
}
