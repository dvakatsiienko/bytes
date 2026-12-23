import type { ReactNode } from 'react';
import { memo } from 'react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  Position,
  useViewportStore,
} from '@xyflow/react';
import { cn } from 'cn';

import type { Arrow, ArrowEnds, Placed } from '../../wire/index.ts';
import type { WordsPlace } from '@/canvas/place.ts';

/** how each kind of part looks. The library draws a part anew whenever anything moves, unless it is memo */

const Words = (props: WordsProps) => {
  const { height, isSelected, part } = props;
  // so many whole lines fit; the rest is cut with an ellipsis, and shows once the part is selected
  const lines = Math.max(1, Math.floor((height - 2 * PAD) / LINE));

  return (
    <span
      style = {{ WebkitLineClamp: isSelected ? 'none' : lines }}
      className = { cn(
        'line-clamp-1 w-full text-sm/5 wrap-anywhere whitespace-pre-line',
        // a part he picked gives its words to be selected; on any other a drag moves the desk
        isSelected && TO_SELECT,
        props.className,
      ) }
      // what is cut shows whole on a hover too
      onPointerEnter = { ({ currentTarget: words }) => {
        words.title =
          words.scrollHeight > words.clientHeight + 1 ? part.text : '';
      } }>
      { props.children ?? part.text }
    </span>
  );
};
/** a mouse selects words with the drag that moves the desk; a finger has a long press for it, and its drag stays the desk's */
const TO_SELECT = matchMedia('(pointer: fine)').matches
  ? 'nopan cursor-text select-text'
  : 'select-text';
/** above and below the words, and one line of them, in canvas px */
const PAD = 10;
const LINE = 20;

/** the line around what is selected: as wide on screen at every zoom */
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
  const { isSelected, part } = props.data;
  // the size it is drawn at, which a tiny one's file does not say
  const { height: h = part.size[ 1 ], width: w = part.size[ 0 ] } = props;

  return (
    <div
      className = { cn('relative flex w-full', props.className) }
      data-id = { props.id }
      style = {{
        // never larger than its place, so arrows meet it; what he picked grows with its words
        [ isSelected ? 'minHeight' : 'height' ]: h,
        paddingBlock:                            Math.min(PAD, Math.max(0, (h - LINE) / 2)),
        paddingInline:                           props.id.startsWith('t') ? 0 : Math.min(16, w / 5),
      }}>
      { props.children }
      { isSelected ? <Selected /> : null }
      { /* the library draws no arrow to a part without one; where it ends is ours */ }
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
  const { isSelected, part } = props.data;
  const [ first = '', ...rest ] = part.text.split('\n');
  const isCard = 'look' in part && part.look === 'card';

  return (
    <Shape
      { ...props }
      className = { cn(
        'part',
        isCard
          ? 'items-start rounded-[18px]'
          : 'items-center rounded-[14px] text-center',
        'look' in part && part.look === 'pill' && 'rounded-full',
      ) }>
      <Words
        className = { isCard ? undefined : 'font-medium' }
        height = { part.size[ 1 ] }
        isSelected = { isSelected }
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
  const { isSelected, part } = props.data;

  return (
    <Shape { ...props } className = 'part items-center rounded-[50%] text-center'>
      <Words
        className = 'font-medium'
        height = { part.size[ 1 ] }
        isSelected = { isSelected }
        part = { part }
      />
    </Shape>
  );
});

const Text = memo((props: NodeProps<PartNode>) => {
  const { isSelected, part } = props.data;

  return (
    <Shape { ...props } className = 'items-start rounded-lg text-desk-ink'>
      <Words height = { part.size[ 1 ] } isSelected = { isSelected } part = { part } />
    </Shape>
  );
});

const Section = memo((props: NodeProps<PartNode>) => {
  const { isSelected, part } = props.data;

  return (
    <Shape
      { ...props }
      className = 'part-section items-start rounded-[22px] text-desk-ink'>
      <Words
        className = 'font-semibold'
        height = { PAD * 2 + LINE }
        isSelected = { isSelected }
        part = { part }
      />
    </Shape>
  );
});

/** a design board goes by its name for now; the board itself comes with the design boards' own step */
const Board = memo((props: NodeProps<PartNode>) => {
  const { isSelected, part } = props.data;
  const board = 'board' in part ? part.board : '';

  // on a low one its name takes all the room
  const isLow = part.size[ 1 ] < 2 * (PAD + LINE);

  return (
    <Shape { ...props } className = 'part flex-col items-start rounded-md'>
      <Words
        className = 'font-medium'
        height = { part.size[ 1 ] - (isLow ? 0 : LINE) }
        isSelected = { isSelected }
        part = {{ ...part, text: part.text || board }}
      />
      { isLow ? null : (
        <span className = 'text-xs/5 text-muted-foreground'>design board</span>
      ) }
    </Shape>
  );
});

const Line = memo((props: EdgeProps<ArrowEdge>) => {
  const { data, id } = props;
  if (!data) return null;
  const { arrow, ends, isLit, isSelected, words, z } = data;
  const [ path ] = getSmoothStepPath({
    borderRadius:   10,
    sourcePosition: SIDES[ ends.from.side ],
    sourceX:        ends.from.x,
    sourceY:        ends.from.y,
    targetPosition: SIDES[ ends.to.side ],
    targetX:        ends.to.x,
    targetY:        ends.to.y,
  });
  const head = `url(#${ isLit ? 'head-lit' : 'head' })`;

  return (
    <>
      <BaseEdge
        interactionWidth = { 20 }
        { ...(arrow.line === 'plain' ? {} : { markerEnd: head }) }
        { ...(arrow.line === 'two-way' ? { markerStart: head } : {}) }
        path = { path }
        className = { cn(
          'arrow',
          arrow.line === 'dashed' && 'arrow-dashed',
          isLit && 'arrow-lit',
          isSelected && 'arrow-selected',
        ) }
      />
      { arrow.text ? (
        <EdgeLabelRenderer>
          <span
            data-id = { id }
            className = { cn(
              'pointer-events-auto absolute w-max cursor-pointer rounded-sm text-center text-xs/4 font-medium text-desk-ink',
              isLit && 'text-foreground',
              isSelected && `outline-2 outline-primary ${ TO_SELECT }`,
            ) }
            style = {{
              maxWidth:  words.width,
              transform: `translate(${ words.x }px, ${ words.y }px) ${ BESIDE[ words.side ] }`,
              zIndex:    z,
            }}>
            { arrow.text }
          </span>
        </EdgeLabelRenderer>
      ) : null }
    </>
  );
});
/** a few px off the line */
const BESIDE = {
  above: 'translate(-50%, calc(-100% - 5px))',
  below: 'translate(-50%, 5px)',
  left:  'translate(calc(-100% - 7px), -50%)',
  right: 'translate(7px, -50%)',
};
const SIDES = {
  bottom: Position.Bottom,
  left:   Position.Left,
  right:  Position.Right,
  top:    Position.Top,
};

/** the two heads every arrow points to: at rest, and of what is selected */
export const Heads = () => {
  return (
    <svg aria-hidden className = 'absolute size-0'>
      <defs>
        { [
          [ 'head', 'fill-desk-ink' ],
          [ 'head-lit', 'fill-foreground' ],
        ].map(([ id, fill ]) => {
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
              <path className = { fill } d = 'M0 .5 10 5 0 9.5 2 5Z' />
            </marker>
          );
        }) }
      </defs>
    </svg>
  );
};

export const nodeTypes = {
  board:   Board,
  box:     Box,
  circle:  Circle,
  section: Section,
  text:    Text,
};
export const edgeTypes = { arrow: Line };

export type PartNode = Node<{ isSelected: boolean; part: Placed }>;
export type ArrowEdge = Edge<{
  arrow:      Arrow;
  ends:       ArrowEnds;
  /** it is selected, or ends on what is */
  isLit:      boolean;
  isSelected: boolean;
  words:      WordsPlace;
  z:          number;
}>;

interface WordsProps {
  children?:  ReactNode;
  className?: string | undefined;
  /** the room its words have, in canvas px */
  height:     number;
  isSelected: boolean;
  part:       Placed;
}

interface ShapeProps extends NodeProps<PartNode> {
  children?: ReactNode;
  className: string;
}
