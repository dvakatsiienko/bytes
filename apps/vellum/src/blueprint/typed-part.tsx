import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';
import { useViewportStore } from '@xyflow/react';
import { cn } from 'cn';

import { LETTERS, lettersOf } from '../../layout/index.ts';
import type { BlueprintPart } from '../../wire/index.ts';
import { MOST_LETTERS } from '../../wire/index.ts';
import { NOT_KEPT } from '@/drafts';
import type { Words } from '@/drafts';
import { Beside } from '@/drafts/beside';
import type { Rect } from '@/geometry';
import { onceLeft } from '@/nav';

/** the words of a part while he types them, in its own place and look; never too small to be read, however far out he is */
export const TypedPart = (props: TypedPartProps) => {
  const { ask, look, wears } = props;
  const { line: lineHigh, size } = lettersOf({
    letters: wears && 'letters' in wears ? wears.letters : undefined,
    text:    '',
  });
  const { h, w, x, y } = props.rect;
  const isAlone = !props.isKept && props.text !== '';
  const [ left, top, zoom ] = useViewportStore(({ transform }) => transform);
  const lineRef = useRef<HTMLTextAreaElement>(null);
  const saveLast = useEffectEvent(() => props.onLeave(false));
  const [ isQuiet ] = useState(props.isQuiet);
  /** a key went down in this line: before that, a repeat is of the one that opened it and is held still */
  const isBegunRef = useRef(false);
  useEffect(() => {
    const line = lineRef.current;
    // the view is his, or on its way there: the browser must not scroll to the line by itself
    if (!isQuiet) line?.focus({ preventScroll: true });
    line?.setSelectionRange(line.value.length, line.value.length);

    // Back, a link and a deleted drawing take the line away with no blur; a reload leaves the words in it
    return () => saveLast();
  }, [ isQuiet ]);
  const scale = Math.max(zoom, LEAST);
  // what is in it and what is not has to be seen, so its frame stands where he drew it, however large the letters are
  const by = look === 'around' ? zoom / scale : 1;
  const at = [ left + (x + w / 2) * zoom, top + (y + h / 2) * zoom ];

  return (
    <div
      data-typed
      className = 'absolute top-0 left-0 z-20 origin-top-left'
      style = {{
        transform: `translate(${ at[ 0 ] }px, ${ at[ 1 ] }px) scale(${ scale }) translate(-50%, -50%)`,
        width:     w * by,
      }}
      onBlur = { (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        // another window is in front, and the line waits for him
        if (document.activeElement !== event.target)
          onceLeft(event.target, () => props.onLeave(false));
      } }>
      <div
        className = { cn('flex outline-2 outline-primary', LOOKS[ look ]) }
        data-colour = {
          look !== 'arrow' && wears && 'colour' in wears
            ? wears.colour
            : undefined
        }
        style = {{
          minHeight:     h * by,
          paddingBlock:  Math.min(10, Math.max(0, (h - 20) / 2)),
          paddingInline: look === 'text' ? 0 : Math.min(16, w / 5),
        }}>
        <Textarea
          ref = { lineRef }
          aria-label = { props.label }
          className = 'field-sizing-content min-h-5 w-full resize-none rounded-none border-0 bg-transparent p-0 [text-align:inherit] text-sm/5 [font-weight:inherit] wrap-anywhere text-inherit shadow-none outline-none focus-visible:ring-0 md:text-sm/5 dark:bg-transparent'
          maxLength = { MOST_LETTERS }
          rows = { 1 }
          value = { props.text }
          style = {
            size === LETTERS
              ? {}
              : { fontSize: size, lineHeight: `${ lineHigh }px` }
          }
          onChange = { (event) => props.onType(event.target.value) }
          onKeyDown = { (event) => {
            if (event.repeat && !isBegunRef.current)
              return event.preventDefault();
            isBegunRef.current = true;
            const isDone =
              event.key === 'Escape' ||
              (event.key === 'Enter' && (event.metaKey || event.ctrlKey));
            if (!isDone || event.nativeEvent.isComposing) return;
            event.preventDefault();
            props.onLeave(true);
          } }
        />
      </div>
      { ask || isAlone || props.beside ? (
        <div className = 'slab absolute top-full left-0 mt-3 flex w-72 flex-col gap-2 rounded-2xl p-3 text-sm'>
          { ask ? (
            <div className = 'flex flex-col gap-2' role = 'alert'>
              <p className = 'line-clamp-6 wrap-anywhere whitespace-pre-line'>
                { ask.says }
              </p>
              <div className = 'flex gap-2'>
                <Button
                  className = 'key h-9 rounded-xl px-3'
                  variant = 'ghost'
                  onClick = { ask.onKeep }>
                  { ask.keep }
                </Button>
                <Button
                  className = 'h-9 rounded-xl px-3'
                  variant = 'ghost'
                  onClick = { ask.onDrop }>
                  { ask.drop }
                </Button>
              </div>
            </div>
          ) : null }
          { isAlone ? (
            <p className = 'text-destructive' role = 'alert'>
              { NOT_KEPT }
            </p>
          ) : null }
          <Beside className = 'wrap-anywhere' words = { props.beside } />
        </div>
      ) : null }
    </div>
  );
};

/** letters of 14 px are 12 in the window */
const LEAST = 12 / 14;
const LOOKS = {
  arrow:  'part items-center rounded-lg text-center',
  box:    'part items-center rounded-[14px] text-center font-medium',
  card:   'part items-start rounded-[18px]',
  circle: 'part items-center rounded-[50%] text-center font-medium',
  ground: 'part part-ground items-start rounded-[14px] font-medium',
  level:  'part items-center rounded-[14px] font-semibold',
  /** a section round parts that are there: they stay in sight */
  around: 'items-start rounded-[22px] bg-primary/8 font-semibold text-desk-ink',
  pill:   'part items-center rounded-full text-center font-medium',
  section:
    'part-section items-start rounded-[22px] font-semibold text-desk-ink',
  text: 'part-text items-start rounded-lg text-desk-ink outline-offset-4',
  /** of a level that is open */
  opened:
    'items-start rounded-[22px] bg-(--tone,var(--tray)) font-semibold text-desk-ink',
  title:
    'items-start rounded-[22px] bg-(--tone-tray,var(--tray)) font-semibold text-desk-ink',
} as const;
export type Look = keyof typeof LOOKS;

interface TypedPartProps {
  /** somebody was at the same part meanwhile, and he says what becomes of his words */
  ask?:
    | {
        drop:   string;
        keep:   string;
        onDrop: () => void;
        onKeep: () => void;
        says:   string;
      }
    | undefined;
  /** other words of this line */
  beside:  Words | undefined;
  /** false: a reload takes what he typed last */
  isKept:  boolean;
  /** it opened by itself, and his keys may be for something else: a press leads into it */
  isQuiet: boolean;
  /** what it is, read aloud */
  label:   string;
  look:    Look;
  /** by a key he goes on with the part, by a press with what he pressed */
  onLeave: (isByKey: boolean) => void;
  onType:  (text: string) => void;
  rect:    Rect;
  text:    string;
  /** the part whose words they are, for its colour and its letters */
  wears?:  BlueprintPart | undefined;
}
