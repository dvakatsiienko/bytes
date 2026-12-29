import {
  Fragment,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@ui/kit/components/toggle-group';
import { useViewportStore } from '@xyflow/react';

import { LETTERS, lettersOf } from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import { COLOURS, isArrow, kindOf } from '../../wire/index.ts';
import type { BlueprintPart, LetterSize } from '../../wire/index.ts';
import { gripsAt } from '@/blueprint/end-grips';
import { roundAll } from '@/blueprint/group.ts';
import { markRect, marksAt } from '@/blueprint/marks';
import type { MarksProps } from '@/blueprint/marks';
import { panelSpot } from '@/blueprint/panel-spot.ts';
import type { Point } from '@/blueprint/place.ts';
import type { Wear } from '@/blueprint/wear.ts';
import type { Rect } from '@/geometry';

/** what he can set on the picked part, or on all he picked, beside it and never over it: only what such a part has */
export const PartPanel = (props: PartPanelProps) => {
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);
  const w = useViewportStore(({ width }) => width);
  const h = useViewportStore(({ height }) => height);
  const { ids, isCovered, isGroup, marks, parts, rects, route, routes } = props;
  // a pan moves all of it together
  const on = useMemo(() => {
    const inWindow = (one: Rect): Rect => ({
      h: one.h * zoom,
      w: one.w * zoom,
      x: one.x * zoom,
      y: one.y * zoom,
    });
    const own = roundAll(rects, ids);

    return {
      grips: route ? gripsAt(route.corners, zoom).map(inWindow) : [],
      line:  route ? piecesOf(route.corners).map(inWindow) : [],
      lines: [ ...routes ].flatMap(([ one, { corners, words }]) =>
        ids.includes(one)
          ? []
          : [ ...piecesOf(corners), ...(words ? [ words ] : []) ].map(inWindow),
      ),
      marks:  marks ? marksAt(marks, zoom).map(markRect) : [],
      others: [ ...rects ].flatMap(([ one, rect ]) =>
        // round several it may stand between them, if there is no other room
        !isGroup && one === ids[ 0 ] ? [] : [ inWindow(rect) ],
      ),
      own:   own && (isGroup ? inWindow(own) : withHandles(inWindow(own))),
      words: route?.words && inWindow(route.words),
    };
  }, [ ids, isGroup, marks, rects, route, routes, zoom ]);
  const moved = (one: Rect): Rect => ({ ...one, x: one.x + x, y: one.y + y });
  const isNarrow = w < NARROW;
  const isCardBelow = isCovered && w < CARD_BELOW;
  const free = {
    h:
      h -
      HEAD -
      (isNarrow || isCardBelow ? FOOT_NARROW : FOOT) -
      (isCardBelow ? h * CARD_HIGH + EDGE : 0),
    w: w - 2 * EDGE - (isCovered && !isCardBelow ? CARD : 0),
    x: EDGE,
    y: HEAD,
  };
  const its = [ on.own, on.words, ...on.line ].flatMap((one) =>
    one ? [ moved(one) ] : [],
  );
  const anchor = its
    .flatMap((one) => within(one, free) ?? [])
    // the part or the words, else the longest piece in sight
    .toSorted((one, other) =>
      on.own || on.words ? 0 : other.w + other.h - (one.w + one.h),
    )[ 0 ];
  // of one that is out of sight there is nothing to stand beside
  if (!anchor) return null;
  const rows = isGroup ? [[ colourFor(parts) ]] : rowsFor(ids[ 0 ], parts[ 0 ]);
  const high = matchMedia('(pointer: coarse)').matches ? 44 : 36;
  const wide = rows.some((groups) => groups.length > 1) ? WIDE : WIDE_OF_ONE;
  const size = { h: rows.length * (high + 4) + 4, w: wide };
  const over = [ ...on.grips, ...on.marks ].map(moved);
  const around = {
    anchor: isNarrow ? { h: 0, w, x: 0, y: free.y + free.h } : anchor,
    free,
    lines:  on.lines.map(moved).filter((one) => within(one, free)),
    never:  [ ...its, ...over ],
    others: on.others.map(moved).filter((one) => within(one, free)),
  };
  const beside = panelSpot(size, around);
  const at =
    isGroup && !beside.isClear
      ? panelSpot(size, { ...around, never: over })
      : beside;
  // so near that it fills the window, or with the card in a low one: a step out and it is back
  if (!at.isClear) return null;
  const rowListJSX = rows.map((groups) => {
    return (
      <div
        key = { groups[ 0 ]?.says }
        data-row
        className = 'flex items-center justify-between'>
        { groups.map((group, index) => {
          return (
            <Fragment key = { group.says }>
              { index > 0 ? (
                <span
                  aria-hidden
                  data-between
                  className = 'h-5 w-px bg-foreground/25'
                />
              ) : null }
              <Choices { ...group } onLeave = { props.onLeave } onSet = { props.onSet } />
            </Fragment>
          );
        }) }
      </div>
    );
  });

  return (
    <Slab at = { at } wide = { wide } onGone = { props.onLeave }>
      { rowListJSX }
    </Slab>
  );
};

/** one thing he can set, each of its choices drawn as what it is; the one it has is pressed */
const Choices = (props: ChoicesProps) => {
  const { all, isBare, now, onLeave, onSet, says } = props;
  const itemListJSX = all.map(({ drawn, name, set }) => {
    return (
      <ToggleGroupItem
        key = { name }
        aria-label = { name }
        className = 'h-9 w-9 min-w-0 rounded-xl px-0 aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:h-11'
        title = { isBare ? undefined : name }
        value = { name }
        onClick = { ({ detail }) => {
          // the next key after a press of his mouse is for the drawing
          if (detail > 0) onLeave();
          if (name !== now) onSet(set);
        } }>
        { drawn }
      </ToggleGroupItem>
    );
  });

  return (
    <ToggleGroup aria-label = { says } spacing = { 1 } value = { [ now ] }>
      { itemListJSX }
    </ToggleGroup>
  );
};

const Slab = (props: SlabProps) => {
  const slabRef = useRef<HTMLDivElement>(null);
  const { at, children, wide } = props;
  const goneWithFocus = useEffectEvent(props.onGone);
  // a tool he takes by its letter, or a pan, takes the panel away under his keys
  useLayoutEffect(() => {
    const slab = slabRef.current;

    return () => {
      if (slab?.contains(document.activeElement)) goneWithFocus();
    };
  }, []);

  return (
    <div
      ref = { slabRef }
      data-panel
      className = 'slab absolute top-0 left-0 z-10 flex flex-col gap-1 rounded-2xl p-1'
      style = {{
        width:     wide,
        transform: `translate(${ Math.round(at.x) }px, ${ Math.round(at.y) }px)`,
      }}
      onKeyDownCapture = { handleWalk }>
      { children }
    </div>
  );
};

/** an arrow key goes from choice to choice, over the rows too; what is in a row is one line of them */
const handleWalk = (event: KeyboardEvent<HTMLElement>) => {
  const way = WAYS[ event.key as keyof typeof WAYS ];
  if (!way || event.altKey || event.ctrlKey || event.metaKey) return;
  // the group of buttons would go round in its own row alone
  event.preventDefault();
  event.stopPropagation();
  const rows = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[data-row]'),
  ].map((row) => [ ...row.querySelectorAll('button') ]);
  const at = rows.findIndex((row) =>
    row.includes(document.activeElement as HTMLButtonElement),
  );
  const own = rows[ at ]?.indexOf(document.activeElement as HTMLButtonElement);
  if (own === undefined) return;
  const middle = (one: Element | undefined) => {
    const { left = 0, width = 0 } = one?.getBoundingClientRect() ?? {};

    return left + width / 2;
  };
  const here = middle(rows[ at ]?.[ own ]);
  const next =
    way[ 1 ] === 0
      ? rows[ at ]?.[ own + way[ 0 ] ]
      : rows[ at + way[ 1 ] ]?.toSorted(
          (one, other) =>
            Math.abs(middle(one) - here) - Math.abs(middle(other) - here),
        )[ 0 ];
  next?.focus();
};
const WAYS = {
  ArrowDown:  [ 0, 1 ],
  ArrowLeft:  [ -1, 0 ],
  ArrowRight: [ 1, 0 ],
  ArrowUp:    [ 0, -1 ],
} as const;

/** the colours, for one or for several; with more than one colour among them none is pressed */
const colourFor = (parts: readonly BlueprintPart[]): Choice => {
  const now = new Set(parts.map((one) => colourOf(one)));

  return {
    all: [ undefined, ...COLOURS ].map((one) => ({
      drawn: (
        <span
          className = { one ? 'swatch' : 'swatch swatch-none' }
          data-colour = { one }
        />
      ),
      name: one ?? 'none',
      set:  { colour: one ?? null },
    })),
    isBare: true,
    now:    now.size === 1 ? ([ ...now ][ 0 ] ?? '') : '',
    says:   'colour',
  };
};

/** what a part of this kind has to set, a row a line */
const rowsFor = (id = '', part?: BlueprintPart): Choice[][] => {
  if (!part) return [];
  const colour = colourFor([ part ]);
  if (isArrow(part))
    return [
      [
        {
          all: LINES.map(([ kind, name ]) => ({
            drawn: <KindDrawn kind = { kind } />,
            name,
            set:   { line: kind === 'one-way' ? null : kind },
          })),
          now:
            LINES.find(([ kind ]) => kind === (part.line ?? 'one-way'))?.[ 1 ] ??
            '',
          says: 'kind of the arrow',
        },
      ],
      [ colour ],
    ];
  const letters: Choice = {
    all: LETTERS_OF.map(([ size, name ]) => ({
      drawn: (
        <span
          className = 'font-medium'
          style = {{
            fontSize: size
              ? lettersOf({ letters: size, text: '' }).size
              : LETTERS,
          }}>
          A
        </span>
      ),
      name,
      set: { letters: size ?? null },
    })),
    now:
      LETTERS_OF.find(
        ([ size ]) => size === ('letters' in part ? part.letters : undefined),
      )?.[ 1 ] ?? '',
    says: 'letters',
  };
  const look: Choice = {
    all: LOOKS.map(([ one, name ]) => ({
      drawn: <LookDrawn look = { one } />,
      name,
      set:   { look: one ?? null },
    })),
    now:
      LOOKS.find(
        ([ one ]) => one === ('look' in part ? part.look : undefined),
      )?.[ 1 ] ?? '',
    says: 'look of the box',
  };

  return [[ colour ], kindOf(id) === 'box' ? [ letters, look ] : [ letters ] ];
};
const colourOf = (part: BlueprintPart) =>
  ('colour' in part && part.colour) || 'none';
const LETTERS_OF: readonly (readonly [LetterSize | undefined, string])[] = [
  [ 'small', 'small letters' ],
  [ undefined, 'normal letters' ],
  [ 'large', 'large letters' ],
];
const LOOKS = [
  [ undefined, 'plain box' ],
  [ 'card', 'card' ],
  [ 'pill', 'pill' ],
] as const;

/** as the page draws each: corners tell them apart, and only a card has its words at the top */
const LookDrawn = (props: { look: (typeof LOOKS)[ number ][ 0 ] }) => {
  const { look } = props;

  return (
    <svg
      aria-hidden
      className = 'size-6 fill-none stroke-current'
      strokeWidth = '1.75'
      viewBox = '0 0 24 24'>
      <rect
        height = '14'
        rx = { look === 'pill' ? 7 : look === 'card' ? 4.5 : 2 }
        width = '20'
        x = '2'
        y = '5'
      />
      { look === 'card' ? (
        <>
          <path d = 'M6 9.5H13' strokeWidth = '2.25' />
          <path className = 'opacity-60' d = 'M6 13.5H16' strokeWidth = '1.25' />
        </>
      ) : null }
    </svg>
  );
};

/** each as small as it is drawn: a line, and its heads */
const KindDrawn = (props: { kind: Kind }) => {
  const { kind } = props;

  return (
    <svg
      aria-hidden
      className = 'size-7 fill-none stroke-current'
      viewBox = '0 0 28 28'>
      <path
        d = 'M2 14H26'
        strokeDasharray = { kind === 'dashed' ? '5 3' : undefined }
        strokeWidth = '1.75'
      />
      { kind === 'plain' ? null : (
        <path d = 'M20 9 26 14 20 19' strokeWidth = '1.75' />
      ) }
      { kind === 'two-way' ? (
        <path d = 'M8 9 2 14 8 19' strokeWidth = '1.75' />
      ) : null }
    </svg>
  );
};
const LINES = [
  [ 'one-way', 'one way' ],
  [ 'two-way', 'both ways' ],
  [ 'plain', 'a line' ],
  [ 'dashed', 'dashed' ],
] as const;
type Kind = (typeof LINES)[ number ][ 0 ];

/** a rect round each piece of a line, with room for its heads and its grips */
const piecesOf = (corners: readonly Point[]): Rect[] =>
  corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return {
      h: Math.abs(to.y - from.y),
      w: Math.abs(to.x - from.x),
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
    };
  });
/** what of it lies in the other; one with no width is a line and still something */
const within = (one: Rect, room: Rect): Rect | undefined => {
  const [ x, y ] = [ Math.max(one.x, room.x), Math.max(one.y, room.y) ];
  const [ w, h ] = [
    Math.min(one.x + one.w, room.x + room.w) - x,
    Math.min(one.y + one.h, room.y + room.h) - y,
  ];

  return w >= 0 && h >= 0 ? { h, w, x, y } : undefined;
};

/** a part with the handles round it: round a tiny one they stand further off (`size-handles.tsx`) */
const withHandles = ({ h, w, x, y }: Rect): Rect => {
  const [ wide, high ] = [ w, h ].map((one) => Math.max(one + 2 * HANDLES, TINY));

  return {
    h: high ?? h,
    w: wide ?? w,
    x: x + (w - (wide ?? w)) / 2,
    y: y + (h - (high ?? h)) / 2,
  };
};
const HANDLES = 13;
const TINY = 62;

/** of the panel, and of what stands at the edges of the window, in window px */
const WIDE = 260;
/** with one group in each row: five colours are the widest */
const WIDE_OF_ONE = 204;
const EDGE = 12;
const HEAD = 72;
const FOOT = 76;
const FOOT_NARROW = 164;
const CARD = 336;
/** in a window that narrow the card stands below, over a higher foot, so much of the window high */
const CARD_BELOW = 768;
const CARD_HIGH = 0.32;
const NARROW = 672;

interface Choice {
  all:     readonly { drawn: ReactNode; name: string; set: Wear }[];
  /** its names are for a screen reader alone, with no hint: he sees what each one is */
  isBare?: boolean;
  now:     string;
  says:    string;
}

interface ChoicesProps extends Choice {
  onLeave: () => void;
  onSet:   (set: Wear) => void;
}

interface SlabProps {
  at:       Point;
  children: ReactNode;
  /** it went away with the focus in it */
  onGone:   () => void;
  wide:     number;
}

interface PartPanelProps {
  /** what is picked; of several the colour alone */
  ids:       readonly string[];
  /** he picked several, of which these can be coloured */
  isGroup:   boolean;
  /** the card about a part stands at the right */
  isCovered: boolean;
  /** none on a picture */
  marks:     MarksProps | undefined;
  /** back to the part */
  onLeave:   () => void;
  onSet:     (set: Wear) => void;
  /** those of them that have something to set */
  parts:     readonly BlueprintPart[];
  rects:     ReadonlyMap<string, Rect>;
  /** of an arrow alone */
  route:     Route | undefined;
  routes:    ReadonlyMap<string, Route>;
}
