import type { ReactNode } from 'react';
import { Fragment, memo, useEffect, useRef } from 'react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  useViewportStore,
} from '@xyflow/react';
import { cn } from 'cn';
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';

import {
  afterSlashes,
  hasLineUnder,
  largestLetters,
  LEAST_SEEN,
  LETTERS,
  lettersOf,
  LINE,
  saysScreen,
  screenTitleHigh,
  sidePad,
  SIGN,
  TEXT_PAD,
  TITLE,
} from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import { COLOURS, isLevel, kindOf } from '../../wire/index.ts';
import type { Arrow, Placed } from '../../wire/index.ts';
import { hintOf } from '@/keys';
import { handleLinkClick } from '@/nav';

/** how each kind of part looks. The library draws a part anew whenever anything moves, unless it is memo */

const Words = (props: WordsProps) => {
  const { beside = 0, height, id, isSelected, isTop, part } = props;
  const [ w ] = part.size;
  const { line, size: own } = lettersOf(part);
  const size = useTopSize(isTop, own, () => {
    // no higher than the part, with a little air, and no larger than leaves the words whole
    const most = Math.max(own, ((height - 8) * own) / line);

    return largestLetters(
      kindOf(id),
      part,
      [ w - 2 * sidePadOf(id, w) - beside, height - 2 * TEXT_PAD ],
      most,
    );
  });
  // so many whole lines fit; the rest is cut with an ellipsis, and shows once the part is selected
  const lines = Math.max(
    1,
    Math.floor((height - 2 * TEXT_PAD) / ((line * size) / own)),
  );

  // an agent may say it anew under a mouse that rests on it
  const wordsRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (wordsRef.current?.matches(':hover'))
      sayWhole(wordsRef.current, part.text);
  }, [ part.text ]);

  return (
    <span
      ref = { wordsRef }
      data-words
      className = { cn(
        'line-clamp-1 w-full text-sm/5 wrap-anywhere whitespace-pre-line',
        // by a double press: a drag from a single one moves the part
        TO_SELECT,
        props.className,
      ) }
      style = {{
        // with no words yet a section still has the strip he holds it by, and presses twice for a title
        minHeight:       Math.min((line * size) / own, part.size[ 1 ]),
        WebkitLineClamp: isSelected ? 'none' : lines,
        ...(size === LETTERS && own === LETTERS
          ? {}
          : { fontSize: size, lineHeight: line / own }),
      }}
      // what is cut shows whole on a hover too
      onPointerEnter = { ({ currentTarget }) =>
        sayWhole(currentTarget, part.text)
      }>
      { props.children ?? part.text }
    </span>
  );
};
/** in the top view of a drawing with levels the words never get too small to be read, however far out he is */
const useTopSize = (
  isTop: boolean | undefined,
  own: number,
  mostOf: () => number,
) => {
  // large ones stay larger than the rest
  const share = Math.max(1, own / LETTERS);
  const wanted = useViewportStore(({ transform }) =>
    isTop ? Math.max(own, Math.ceil((LEAST_SEEN / transform[ 2 ]) * share)) : own,
  );

  return wanted === own ? own : Math.min(wanted, mostOf());
};
/** the room at each side of a part's words, in canvas px */
const sidePadOf = (id: string, w: number) =>
  kindOf(id) === 'text' ? 0 : sidePad(w);
const sayWhole = (words: HTMLElement, text: string) => {
  words.title = words.scrollHeight > words.clientHeight + 1 ? text : '';
};
const TO_SELECT = 'select-text';

/** the line around what is selected: as wide in the window at every zoom */
const Selected = () => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);

  return (
    <span
      aria-hidden
      data-selected
      className = 'pointer-events-none absolute rounded-[inherit]'
      style = {{
        inset:   -4 / zoom,
        outline: `${ 2 / zoom }px solid var(--primary)`,
      }}
    />
  );
};

const Shape = (props: ShapeProps) => {
  const { isSelected, isUnsaved, part } = props.data;
  // the size it is drawn at, which may be larger than the file's beside an open level
  const { height: h = part.size[ 1 ], width: w = part.size[ 0 ] } = props;

  return (
    <div
      className = { cn('relative flex w-full', props.className) }
      data-colour = { 'colour' in part ? part.colour : undefined }
      data-id = { props.id }
      style = {{
        // never larger than its place, so arrows meet it; what he picked grows with its words
        ...(isSelected && !isLevel(part) ? { minHeight: h } : { height: h }),
        // a level grows and shrinks by its height, picked or not
        ...(isSelected && isLevel(part) && { minHeight: 'fit-content' }),
        paddingBlock:  Math.min(TEXT_PAD, Math.max(0, (h - LINE) / 2)),
        paddingInline: sidePadOf(props.id, w),
      }}>
      { props.children }
      { isSelected ? <Selected /> : null }
      { isUnsaved ? (
        <span
          data-not-saved
          className = 'pointer-events-none absolute inset-0 rounded-[inherit] outline-2 outline-offset-2 outline-destructive outline-dashed'>
          <span className = 'sr-only'>not saved yet</span>
        </span>
      ) : null }
      { /* the one that `HANDLES` tells of: the library looks for it once it measures the part */ }
      <Handle
        className = 'invisible'
        isConnectable = { false }
        position = { Position.Top }
        type = 'source'
      />
    </div>
  );
};

const Box = memo((props: NodeProps<PartNode>) => {
  const { isGround, isSelected, isTop, part } = props.data;
  const [ first = '', ...rest ] = part.text.split('\n');
  const isCard = 'look' in part && part.look === 'card';

  return (
    <Shape
      { ...props }
      className = { cn(
        'part',
        isCard ? 'items-start rounded-[18px]' : 'rounded-[14px]',
        isGround
          ? 'part-ground items-start'
          : !isCard && 'items-center text-center',
        'look' in part && part.look === 'pill' && 'rounded-full',
      ) }>
      <Words
        className = { isCard ? undefined : 'font-medium' }
        height = { isGround ? TITLE : part.size[ 1 ] }
        id = { props.id }
        isSelected = { isSelected }
        isTop = { isTop }
        part = { part }>
        { isCard ? (
          <>
            <span className = 'font-semibold'>{ first }</span>
            { rest.length > 0 ? (
              <span className = 'text-muted-foreground'>
                { `\n${ rest.join('\n') }` }
              </span>
            ) : null }
          </>
        ) : undefined }
      </Words>
    </Shape>
  );
});

const Circle = memo((props: NodeProps<PartNode>) => {
  const { isGround, isSelected, isTop, part } = props.data;

  return (
    <Shape
      { ...props }
      className = { cn(
        'part items-center rounded-[50%] text-center',
        // words with no ground of their own are read on it
        isGround && 'colour' in part && part.colour && 'part-ground',
      ) }>
      <Words
        className = 'font-medium'
        height = { part.size[ 1 ] }
        id = { props.id }
        isSelected = { isSelected }
        isTop = { isTop }
        part = { part }
      />
    </Shape>
  );
});

const Text = memo((props: NodeProps<PartNode>) => {
  const { isSelected, isTop, part } = props.data;

  return (
    <Shape
      { ...props }
      className = 'part-text items-start rounded-lg text-desk-ink'>
      <Words
        height = { part.size[ 1 ] }
        id = { props.id }
        isSelected = { isSelected }
        isTop = { isTop }
        part = { part }
      />
    </Shape>
  );
});

const Section = memo((props: NodeProps<PartNode>) => {
  const { isSelected, isTop, level, part } = props.data;
  if (level?.isOpen === false)
    return (
      <Shape
        { ...props }
        className = 'part part-closed items-center gap-2 rounded-[14px]'>
        <span className = 'flex min-w-0 flex-1 flex-col'>
          <Words
            beside = { 24 }
            className = 'font-semibold'
            // less the line that says how much it holds
            height = { part.size[ 1 ] - LINE }
            id = { props.id }
            isSelected = { isSelected }
            isTop = { isTop }
            part = { part }
          />
          <span className = 'truncate text-xs/5 text-muted-foreground tabular-nums'>
            { level.says }
            { level.said ? (
              <>
                ,{ ' ' }
                <a
                  data-said
                  className = 'pointer-events-auto rounded-sm underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid'
                  draggable = { false }
                  href = { level.said.path }
                  // what an open level lies over is in no way of the Tab key
                  tabIndex = { level.isUnder ? -1 : undefined }
                  title = 'open the first one'
                  onClick = { handleLinkClick }>
                  { level.said.says }
                </a>
              </>
            ) : null }
          </span>
        </span>
        <ChevronRightIcon aria-hidden className = 'size-4 shrink-0' />
      </Shape>
    );

  return (
    <Shape
      { ...props }
      className = { cn(
        'part-section items-start rounded-[22px] text-desk-ink',
        level && 'part-open gap-2',
      ) }>
      <Words
        beside = { level ? SIGN : 0 }
        className = 'font-semibold'
        height = { TITLE }
        id = { props.id }
        isSelected = { isSelected }
        isTop = { isTop }
        part = { part }
      />
      <Edge />
      { level ? (
        <button
          data-fold
          aria-label = { `close ${ part.text }` }
          className = '-mt-2.5 -mr-3 grid size-11 shrink-0 place-items-center rounded-xl hover:text-foreground'
          tabIndex = { -1 }
          title = { `close (${ hintOf('closeOne') })` }
          type = 'button'>
          <ChevronDownIcon aria-hidden className = 'size-5' />
        </button>
      ) : null }
    </Shape>
  );
});
/** the rim of a section, where he takes hold of it: as wide in the window at every zoom, and never over its title */
const Edge = () => {
  const wide = useViewportStore(({ transform }) =>
    Math.min(12, Math.ceil(EDGE_PX / transform[ 2 ])),
  );

  return [
    'inset-x-0 top-0',
    'inset-x-0 bottom-0',
    'inset-y-0 left-0',
    'inset-y-0 right-0',
  ].map((side) => (
    <div
      key = { side }
      aria-hidden
      data-edge
      className = { cn('absolute', side) }
      style = { side.includes('inset-x') ? { height: wide } : { width: wide } }
    />
  ));
};
const EDGE_PX = 8;
/** a design's screen: its title, and under it the picture of its whole page; its name alone until there is one, or where it is too low for both */
const Screen = memo((props: NodeProps<PartNode>) => {
  const { gone, image, isSelected, isTop, part } = props.data;
  const screen = 'screen' in part ? part.screen : '';
  const [ wide, high ] = part.size;
  const title = image === undefined ? 0 : screenTitleHigh(part, wide);
  const isShown = image !== undefined && high - title >= LEAST_SHOWN;

  // its name comes first: the line under it is there where it has room
  const isBare =
    isShown || (saysScreen(part) && !gone) || !hasLineUnder(part, part.size);

  return (
    <Shape
      { ...props }
      className = { cn(
        'part flex-col items-start rounded-md',
        isBare && !isShown && 'justify-center',
      ) }>
      <Words
        className = 'shrink-0 font-medium'
        id = { props.id }
        isSelected = { isSelected }
        isTop = { isTop }
        part = {{ ...part, text: part.text || screen }}
        // over its picture it has room for all of its lines, and in the top view for larger letters
        height = {
          isShown ? Math.max(title, high / 3) : high - (isBare ? 0 : LINE)
        }
      />
      { isShown ? (
        <span className = 'relative -mx-4 mt-2.5 -mb-2.5 min-h-0 flex-1 self-stretch overflow-hidden rounded-b-md border-t border-(--edge-dark)'>
          <img
            alt = ''
            className = 'absolute inset-0 size-full object-contain object-top'
            decoding = 'async'
            draggable = { false }
            src = { image }
          />
          { gone ? (
            <span className = 'absolute inset-x-0 bottom-0 truncate bg-card px-4 text-xs/5 text-muted-foreground'>
              gone since { gone }
            </span>
          ) : null }
        </span>
      ) : null }
      { isBare ? null : (
        <span className = 'text-xs/5 text-muted-foreground'>
          { gone ? `gone since ${ gone }` : 'screen of a design' }
        </span>
      ) }
    </Shape>
  );
});
/** the least strip of the page under a title, in canvas px */
const LEAST_SHOWN = 20;

const Line = memo((props: EdgeProps<ArrowEdge>) => {
  const { data, id } = props;
  if (!data) return null;
  const { arrow, isLit, isSelected, route, z } = data;
  const { corners, words } = route;
  const head = `url(#${ arrow.colour ? `head-${ arrow.colour }` : isLit ? 'head-lit' : 'head' })`;

  return (
    <>
      <BaseEdge
        interactionWidth = { 20 }
        { ...(arrow.line === 'plain' ? {} : { markerEnd: head }) }
        { ...(arrow.line === 'two-way' ? { markerStart: head } : {}) }
        data-colour = { arrow.colour }
        path = { pathOf(corners) }
        className = { cn(
          'arrow',
          arrow.line === 'dashed' && 'arrow-dashed',
          isLit && 'arrow-lit',
          isSelected && 'arrow-selected',
        ) }
      />
      { words ? (
        <EdgeLabelRenderer>
          <span
            data-words
            data-id = { id }
            className = { cn(
              'pointer-events-auto absolute rounded-sm text-xs/4 font-medium wrap-anywhere whitespace-pre-line text-desk-ink',
              isLit && 'text-foreground',
              TO_SELECT,
              isSelected && 'outline-2 outline-primary',
            ) }
            style = {{
              textAlign: words.align,
              transform: `translate(${ words.x }px, ${ words.y }px)`,
              width:     words.w,
              zIndex:    z,
            }}>
            { withBreaks(arrow.text ?? '') }
          </span>
        </EdgeLabelRenderer>
      ) : null }
    </>
  );
});
const withBreaks = (text: string) =>
  afterSlashes(text).map((piece, index) => (
    // the pieces of one text, in their order
    <Fragment key = { index }>
      { index > 0 ? <wbr /> : null }
      { piece }
    </Fragment>
  ));

/** a line with its corners rounded, less where a piece is short */
export const pathOf = (corners: Route[ 'corners' ]) =>
  corners
    .map((corner, index) => {
      const [ before, after ] = [ corners[ index - 1 ], corners[ index + 1 ] ];
      if (!before) return `M${ corner.x } ${ corner.y }`;
      if (!after) return `L${ corner.x } ${ corner.y }`;
      const [ start, end ] = [ before, after ].map((other) => {
        const far = Math.hypot(other.x - corner.x, other.y - corner.y);
        const share = Math.min(BEND, far / 2) / far;

        return `${ corner.x + (other.x - corner.x) * share } ${ corner.y + (other.y - corner.y) * share }`;
      });

      return `L${ start }Q${ corner.x } ${ corner.y } ${ end }`;
    })
    .join('');
const BEND = 10;

/** the heads every arrow points to: at rest, of what is selected, and one a colour */
export const Heads = () => {
  return (
    <svg aria-hidden className = 'absolute size-0'>
      <defs>
        { [
          [ 'head', 'fill-desk-ink' ],
          [ 'head-lit', 'fill-foreground' ],
          ...COLOURS.map((one) => [ `head-${ one }`, 'fill-(--tone-line)', one ]),
        ].map(([ id, fill, colour ]) => {
          return (
            <marker
              key = { id }
              id = { id }
              markerHeight = '10'
              markerUnits = 'userSpaceOnUse'
              markerWidth = '10'
              orient = 'auto-start-reverse'
              refX = '9'
              refY = '5'>
              <path
                className = { fill }
                d = 'M0 .5 10 5 0 9.5 2 5Z'
                data-colour = { colour }
              />
            </marker>
          );
        }) }
      </defs>
    </svg>
  );
};

export const nodeTypes = {
  screen:  Screen,
  box:     Box,
  circle:  Circle,
  section: Section,
  text:    Text,
};
export const edgeTypes = { arrow: Line };

export type PartNode = Node<{
  /** the day a design's screen was first missed */
  gone?:      string | undefined;
  /** the picture of a design's screen, once there is one */
  image?:     string | undefined;
  /** others stand on it: its words make room for them */
  isGround:   boolean;
  isSelected: boolean;
  /** it stands in the top view of a drawing that has levels */
  isTop:      boolean;
  /** an edit of his on it is held up */
  isUnsaved:  boolean;
  /** a section that opens and closes, and how much it holds */
  level?:
    | {
        isOpen:  boolean;
        /** another one that is open lies over it */
        isUnder: boolean;
        /** the comments in it while it is closed */
        said:    { path: string; says: string } | undefined;
        says:    string;
      }
    | undefined;
  part: Placed;
}>;
export type ArrowEdge = Edge<{
  arrow:      Arrow;
  /** it is selected, or ends on what is */
  isLit:      boolean;
  isSelected: boolean;
  route:      Route;
  z:          number;
}>;

interface WordsProps {
  children?:  ReactNode;
  className?: string | undefined;
  /** the room its words have, in canvas px */
  height:     number;
  isSelected: boolean;
  /** what stands beside the words, in canvas px */
  beside?:    number;
  id:         string;
  isTop?:     boolean | undefined;
  part:       Placed;
}

interface ShapeProps extends NodeProps<PartNode> {
  children?: ReactNode;
  className: string;
}
