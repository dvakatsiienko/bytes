import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PointerEvent, ReactNode } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { Background, ConnectionMode, ReactFlow } from '@xyflow/react';

import { linesIn, rectsOf, routesOf } from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import type {
  BoardOnCanvas,
  CanvasPart,
  CanvasSpot,
  CommentView,
  PictureView,
  Theme,
} from '../../wire/index.ts';
import {
  canvasHome,
  canvasPath,
  isArrow,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import { AwakeSheet, BoardBar, sheetOf, useAwake } from '@/canvas/awake';
import {
  idsInView,
  pictureUrl,
  useInView,
  useSystemTheme,
} from '@/canvas/boards.ts';
import { useBoards } from '@/canvas/client.ts';
import type { Point } from '@/canvas/marks';
import { LineHolder, Marks, middleOf, pointOf } from '@/canvas/marks';
import type { ArrowEdge, PartNode } from '@/canvas/parts';
import { edgeTypes, Heads, nodeTypes } from '@/canvas/parts';
import type { Parts, Way } from '@/canvas/place.ts';
import { depthOf, nameOf, partBeside, partNear } from '@/canvas/place.ts';
import { ZoomBar } from '@/canvas/zoom-bar';
import { dayOf } from '@/clock';
import type { Rect, Size, View } from '@/geometry';
import {
  boundsOf,
  fillView,
  fitOf,
  frameDrawing,
  MAX_SCALE,
  MIN_SCALE,
  showPart,
} from '@/geometry';
import {
  isInPlace,
  isTyping,
  leadOn,
  leaveLine,
  letterOf,
  REFRAME_EVENT,
} from '@/nav';

/**
 * A drawing to look at: pan, zoom, and one part of it selected, which the path
 * says, or one comment open on what it is about. Nothing in here writes, so no key and no hand can change the file. What
 * an agent changes shows while he looks, and his place, zoom and part stay.
 */
export const Drawing = (props: DrawingProps) => {
  const { line, name, picture, selected, talk } = props;
  const opened = talk?.comments.find(
    ({ number, place }) => number === talk.openComment && place.is === 'here',
  )?.spot;
  /** what the path leads to */
  const target: CanvasSpot | undefined =
    selected === undefined ? opened : { part: selected };
  /** the part that is shown as picked: the one he writes on comes first */
  const lit = partIn(line?.spot) ?? partIn(target);
  const parts: Parts = useMemo(
    () => new Map(Object.entries(props.parts)),
    [ props.parts ],
  );
  const rects = useMemo(() => rectsOf(parts), [ parts ]);
  const boardRects = useMemo(
    () => new Map([ ...rects ].filter(([ id ]) => kindOf(id) === 'board')),
    [ rects ],
  );
  const boards = useBoards(name, boardRects.size > 0);
  const theme = useSystemTheme();
  const { awake, letGo, wake, why } = useAwake(name);
  const routes = useMemo(() => routesOf(parts, rects), [ parts, rects ]);
  const deskRef = useRef<HTMLElement>(null);
  const flowRef = useRef<ReactFlowInstance<PartNode, ArrowEdge>>(undefined);
  /** where the view travels to, or stands: a press that comes on the way counts from there */
  const goalRef = useRef<View>(undefined);
  /** the first view is worked out before anything is drawn, so the drawing never jumps into its place */
  const [ first, setFirst ] = useState<View>();
  /** what the view was last put on: all of the drawing, the selected part, or a place he found himself */
  const shownRef = useRef<'all' | 'awake' | 'part' | 'place'>('all');
  /** his place before he woke a board: he is back there once it is let go */
  const beforeRef = useRef<{ shown: 'all' | 'part' | 'place'; view: View }>(
    undefined,
  );
  const pressRef = useRef<Press>(undefined);

  const pick = (id: string | undefined) => {
    // a comment that is open is let go of like a part
    if (id !== selected || talk?.openComment !== undefined)
      leadOn(canvasPath(name, id));
  };
  const all = useMemo(() => boundsOf([ ...rects.values() ]), [ rects ]);
  const sizeNow = (): Size => ({
    h: deskRef.current?.clientHeight ?? 1,
    w: deskRef.current?.clientWidth ?? 1,
  });
  const viewNow = (): View | undefined => {
    if (goalRef.current) return goalRef.current;
    const view = flowRef.current?.getViewport();

    return view && { scale: view.zoom, x: view.x, y: view.y };
  };
  const goTo = (view: View | null, ms = glideMs()) => {
    if (!view) return;
    goalRef.current = view;
    flowRef.current?.setViewport(
      { x: view.x, y: view.y, zoom: view.scale },
      { duration: ms },
    );
  };
  const wholeView = () => frameDrawing(all, sizeNow());
  /** the view that shows what is selected; none when it is in sight, or is not there */
  const partView = (from: View | undefined) => {
    if (!target) return null;
    const show = (rect: Rect, least: number) =>
      showPart(
        rect,
        all,
        from,
        sizeNow(),
        // pressed on the drawing: he sees it already, so his zoom stays
        from && isInPlace() ? from.scale : least,
      );
    if (!('part' in target)) {
      const point = pointOf(rects, target);

      return point ? show(dotAt(point), READABLE) : null;
    }
    const rect = boxOf(parts, rects, routes, target.part);
    if (!rect) return null;
    const kind = kindOf(target.part);
    const whole = fitOf(rect, sizeNow());
    // too long to be seen whole: its longest piece, by the middle
    if (kind === 'arrow' && whole < MIN_SCALE) {
      const middle = middleOf(routes.get(target.part));

      return show(middle ? dotAt(middle) : rect, READABLE);
    }

    // a section and an arrow come as large as the window lets all of them be, their words may stay small
    return show(
      rect,
      kind === 'arrow' || kind === 'section'
        ? Math.min(READABLE, whole)
        : READABLE,
    );
  };
  const fit = (ms?: number) => {
    shownRef.current = 'all';
    goTo(wholeView(), ms);
  };
  const wakeBoard = (id: string) => {
    const board = boards?.[ id ];
    const rect = rects.get(id);
    if (!board || !('file' in board) || !rect || awake?.id === id) return;
    const view = viewNow();
    if (view && shownRef.current !== 'awake')
      beforeRef.current = { shown: shownRef.current, view };
    const sheet = sheetOf(rect, board);
    const image = pictureUrl(name, id, board, theme);
    void wake({ ...board, id, image, sheet }).then((isDone) => {
      if (!isDone) letBoardGo();
    });
    shownRef.current = 'awake';
    goTo(fillView(sheet, sizeNow()));
  };
  const letBoardGo = () => {
    letGo();
    const before = beforeRef.current;
    beforeRef.current = undefined;
    // a place he went to meanwhile is his
    if (!before || shownRef.current !== 'awake') return;
    shownRef.current = before.shown;
    // the window may be another size by now: what he had in sight comes back into it
    goTo(
      before.shown === 'all'
        ? wholeView()
        : (before.shown === 'part' && partView(before.view)) || before.view,
    );
  };
  const zoomBy = (factor: number) => {
    const view = viewNow();
    if (!view) return;
    shownRef.current = 'place';
    const { h, w } = sizeNow();
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
    const ratio = scale / view.scale;
    goTo({
      scale,
      x: w / 2 - (w / 2 - view.x) * ratio,
      y: h / 2 - (h / 2 - view.y) * ratio,
    });
  };

  useInView(name, boardRects, theme, () => ({
    size: sizeNow(),
    view: viewNow(),
  }));

  // a board he is in stays, whatever becomes of the drawing
  const isEmpty = rects.size === 0 && !awake;
  // once all is deleted, what is drawn next may stand anywhere
  const start = useEffectEvent(() => {
    const view = picture ?? partView(undefined);
    shownRef.current = view ? 'part' : 'all';
    setFirst(isEmpty ? undefined : (view ?? wholeView()));
  });
  useLayoutEffect(() => start(), [ isEmpty ]);

  const show = useEffectEvent(() => {
    const view = partView(viewNow());
    if (!view) return;
    shownRef.current = 'part';
    goTo(view);
  });
  useEffect(() => show(), [ selected, talk?.openComment ]);

  const refit = useEffectEvent(() => {
    if (picture) return;
    if (shownRef.current === 'all') goTo(wholeView(), 0);
    if (shownRef.current === 'awake' && awake)
      goTo(fillView(awake.sheet, sizeNow()), 0);
    // a part he let go of leaves the view where it is, as a place he found himself does
    if (shownRef.current === 'part') goTo(partView(viewNow()), 0);
  });
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const size = new ResizeObserver(() => refit());
    size.observe(desk);
    const again = () => show();
    window.addEventListener(REFRAME_EVENT, again);

    return () => {
      size.disconnect();
      window.removeEventListener(REFRAME_EVENT, again);
    };
  }, []);

  const walk = (way: Way) => {
    if (lit !== undefined && rects.has(lit))
      return pick(partBeside(rects, lit, way) ?? lit);
    const view = viewNow();
    const { h, w } = sizeNow();
    if (view)
      pick(
        partNear(parts, rects, {
          x: (w / 2 - view.x) / view.scale,
          y: (h / 2 - view.y) / view.scale,
        }),
      );
  };
  const pan = (way: Way) => {
    const view = viewNow();
    if (!view) return;
    shownRef.current = 'place';
    const [ x, y ] = STEPS[ way ];
    goTo({ scale: view.scale, x: view.x - x, y: view.y - y });
  };
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isTyping(event.target)
    )
      return;
    if (isWay(event.key)) {
      event.preventDefault();
      if (event.shiftKey) pan(event.key);
      else walk(event.key);

      return;
    }

    switch (letterOf(event)) {
      case '+':
      case '=':
        return zoomBy(ZOOM_STEP);
      case '-':
      case '_':
        return zoomBy(1 / ZOOM_STEP);
      case 'f':
        return fit();
      case 'Enter': {
        // a link or a key that has the focus takes it as its own press
        const isTaken =
          event.target instanceof Element && event.target.closest('a, button');
        const rect = selected === undefined ? undefined : rects.get(selected);
        if (props.onPoint && selected !== undefined && !isTaken) {
          event.preventDefault();
          const box = boxOf(parts, rects, routes, selected);

          return box && props.onPoint({ at: box, spot: { part: selected } });
        }
        if (selected !== undefined && kindOf(selected) === 'board' && !isTaken)
          return wakeBoard(selected);
        const inner =
          rect && !isTaken && partNear(parts, rects, rect, selected);
        if (inner) pick(inner);

        return;
      }
      case 'Escape': {
        // this one ends the pointing
        if (props.onPoint) return;
        if (awake) return letBoardGo();
        const part = selected === undefined ? undefined : parts.get(selected);

        return pick(isPlaced(part) ? part.in : undefined);
      }
      default:
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', listen);

    return () => window.removeEventListener('keydown', listen);
  }, []);

  // the library takes a hand that shakes by one px for a drag; its own click never comes then
  const handlePress = (event: PointerEvent) => {
    const id = idAt(event.target);
    // a press on the drawing stops a view that travels, and no move tells of it
    if (id !== ELSEWHERE) {
      goalRef.current = undefined;
      leaveLine();
    }
    // a second finger is a pinch
    pressRef.current =
      event.button === 0 && event.isPrimary
        ? {
            id,
            isOnTitle:
              event.target instanceof Element &&
              event.target.closest('.part-section > span') !== null,
            x: event.clientX,
            y: event.clientY,
          }
        : undefined;
  };
  const handleRelease = (event: PointerEvent) => {
    const press = pressRef.current;
    pressRef.current = undefined;
    if (!press || press.id === ELSEWHERE) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (moved > CLICK_SLOP) return;
    if (!props.onPoint) {
      if (awake) {
        if (press.id === awake.id) return;
        letBoardGo();
        // beside it is no part: he only leaves the board
        if (press.id === undefined) return;
      }

      return pick(press.id);
    }
    const point = flowRef.current?.screenToFlowPosition(press);
    if (point)
      props.onPoint({
        at:   point,
        spot: spotAt(rects, point, press.id, press.isOnTitle),
      });
  };
  /** one notch of a wheel has a start and no move after it, a long drag has moves long after its start */
  const handleMove = (event: unknown) => {
    // a glide of ours has no event
    if (!event) return;
    shownRef.current = 'place';
    goalRef.current = undefined;
  };
  const nodes = useMemo(
    () =>
      [ ...rects ].flatMap(([ id, rect ]): PartNode[] => {
        const part = parts.get(id);
        if (!isPlaced(part)) return [];
        const kind = kindOf(id);
        const isSelected = id === lit;
        const isAwake = id === awake?.id;
        const image =
          kind === 'board'
            ? pictureUrl(name, id, boards?.[ id ], theme)
            : undefined;
        const board = boards?.[ id ];
        const gone =
          board && 'why' in board && board.since !== undefined
            ? dayOf(board.since)
            : undefined;
        const zIndex =
          kind === 'section'
            ? depthOf(parts, id)
            : isSelected
              ? OVER_ALL
              : OVER_ARROWS;

        return [
          sameNode(
            part,
            [ id, rect, isSelected, zIndex, image, isAwake, gone ],
            () => ({
              data:     { gone, image, isSelected, part },
              height:   rect.h,
              id,
              position: { x: rect.x, y: rect.y },
              // the board itself stands in its place
              style:    isAwake ? { visibility: 'hidden' } : {},
              type:     kind,
              width:    rect.w,
              zIndex,
            }),
          ),
        ];
      }),
    [ awake?.id, boards, lit, name, parts, rects, theme ],
  );
  const edges = useMemo(() => {
    // one with an end that is not there is named beside the drawing
    return [ ...routes ].flatMap(([ id, route ]): ArrowEdge[] => {
      const arrow = parts.get(id);
      if (!arrow || !isArrow(arrow)) return [];
      const isSelected = id === lit;
      const isLit = isSelected || arrow.from === lit || arrow.to === lit;

      return [
        sameEdge(arrow, [ id, route, isLit, isSelected ], () => ({
          data: {
            arrow,
            isLit,
            isSelected,
            route,
            z: isLit ? OVER_ALL + 1 : OVER_ARROWS + 1,
          },
          id,
          source: arrow.from,
          target: arrow.to,
          type:   'arrow',
          zIndex: isLit ? ARROWS + 1 : ARROWS,
        })),
      ];
    });
  }, [ lit, parts, routes ]);
  const barId = awake?.id ?? selected;
  const barRect = awake?.sheet ?? rects.get(selected ?? '');
  const barJSX =
    barId !== undefined &&
    barRect &&
    (awake || boards?.[ barId ]) &&
    !picture &&
    !line &&
    !props.onPoint ? (
      <BoardBar
        board = { boards?.[ barId ] }
        isAwake = { awake !== undefined }
        rect = { barRect }
        why = { why?.id === barId ? why.says : undefined }
        from = {{
          canvas: name,
          comments:
            talk?.comments.filter(
              ({ spot, state }) => partIn(spot) === barId && state === 'open',
            ).length ?? 0,
          part: barId,
        }}
        onLetGo = { letBoardGo }
        onWake = { () => wakeBoard(barId) }
      />
    ) : null;
  const isDrawn = usePictureDrawn(
    picture &&
      isPictured(
        // one outside of it is not asked for, so its picture may never come
        idsInView(boardRects, picture, { h: innerHeight, w: innerWidth }),
        boards,
        theme,
      )
      ? edges.length
      : undefined,
    picture !== undefined,
  );

  return (
    <section
      ref = { deskRef }
      aria-label = { `${ name }, a drawing` }
      className = 'drawing absolute inset-0'
      data-picture = { isDrawn ? 'drawn' : undefined }
      data-pointing = { props.onPoint ? '' : undefined }
      onPointerDown = { handlePress }
      onPointerUp = { handleRelease }>
      <Heads />
      { first ? (
        <ReactFlow
          disableKeyboardA11y
          panOnScroll
          connectionMode = { ConnectionMode.Loose }
          defaultViewport = {{ x: first.x, y: first.y, zoom: first.scale }}
          deleteKeyCode = { null }
          edges = { edges }
          edgesFocusable = { false }
          edgeTypes = { edgeTypes }
          elementsSelectable = { false }
          maxZoom = { MAX_SCALE }
          minZoom = { MIN_SCALE }
          multiSelectionKeyCode = { null }
          nodes = { nodes }
          nodesConnectable = { false }
          nodesDraggable = { false }
          nodesFocusable = { false }
          nodeTypes = { nodeTypes }
          panActivationKeyCode = { null }
          panOnScrollSpeed = { 1 }
          proOptions = {{ hideAttribution: picture !== undefined }}
          selectionKeyCode = { null }
          zIndexMode = 'manual'
          zoomOnDoubleClick = { false }
          onInit = { (flow) => {
            flowRef.current = flow;
            goalRef.current = undefined;
          } }
          onMove = { handleMove }
          onMoveStart = { handleMove }>
          <Background color = 'var(--desk-dot)' gap = { 22 } size = { 2.2 } />
          { talk ? (
            <Marks
              comments = { talk.comments }
              home = { canvasHome(name) }
              openComment = { talk.openComment }
              rects = { rects }
              routes = { routes }
            />
          ) : null }
          { awake ? (
            <AwakeSheet
              key = { awake.id }
              awake = { awake }
              canPress = { !props.onPoint }
              onEscape = { letBoardGo }
            />
          ) : null }
          { barJSX }
          { line ? <LineHolder at = { line.at }>{ line.node }</LineHolder> : null }
          { picture ? null : (
            <ZoomBar
              onFit = { () => fit() }
              onZoom = { (isIn) => zoomBy(isIn ? ZOOM_STEP : 1 / ZOOM_STEP) }
            />
          ) }
        </ReactFlow>
      ) : (
        <p className = 'absolute inset-0 grid place-items-center p-6 text-sm text-desk-ink'>
          nothing is drawn here yet
        </p>
      ) }
      <p aria-live = 'polite' className = 'sr-only'>
        { awake
          ? `${ awake.title } is awake, Esc lets it go`
          : lit === undefined
            ? ''
            : nameOf(parts, lit) }
      </p>
    </section>
  );
};

/** the library draws the arrows after it measured the parts, and the letters come last: a picture waits for both */
const usePictureDrawn = (arrows: number | undefined, isAsked: boolean) => {
  const [ isDrawn, setIsDrawn ] = useState(false);
  useEffect(() => {
    if (!isAsked) return;
    // the picture of a board may never come
    const late = setTimeout(() => setIsDrawn(true), LONGEST_MS);

    return () => clearTimeout(late);
  }, [ isAsked ]);
  useEffect(() => {
    if (arrows === undefined) return;
    let frame = 0;
    const look = () => {
      if (document.querySelectorAll('.react-flow__edge').length < arrows)
        frame = requestAnimationFrame(look);
      else
        void Promise.all([
          document.fonts.ready,
          ...[ ...document.images ].map((image) =>
            image.decode().catch(() => undefined),
          ),
        ]).then(() => {
          frame = requestAnimationFrame(() => setIsDrawn(true));
        });
    };
    frame = requestAnimationFrame(look);

    return () => cancelAnimationFrame(frame);
  }, [ arrows ]);

  return isDrawn;
};

/** a call of the browser that waits for it ends after 20 s, and began before this page did */
const LONGEST_MS = 15_000;
/** each of these boards that is there has the picture of this theme */
const isPictured = (
  ids: readonly string[],
  boards: Readonly<Record<string, BoardOnCanvas>> | undefined,
  theme: Theme,
) =>
  ids.length === 0 ||
  (boards !== undefined &&
    ids.every((id) => {
      const board = boards[ id ];

      return !board || 'why' in board || board.pictures[ theme ] !== undefined;
    }));

/**
 * What was made of a part last time, while all it was made from is the same: an
 * edit of one part among thousands then draws that one anew and no other. A read
 * of the canvas keeps the object of every part that did not change.
 */
const keepSame = <Made,>() => {
  const made = new WeakMap<CanvasPart, { from: string; made: Made }>();

  return (part: CanvasPart, from: readonly unknown[], make: () => Made) => {
    const now = JSON.stringify(from);
    const last = made.get(part);
    if (last?.from === now) return last.made;
    const next = make();
    made.set(part, { from: now, made: next });

    return next;
  };
};
const sameNode = keepSame<PartNode>();
const sameEdge = keepSame<ArrowEdge>();

/** the part or the arrow under a press; none on the bare desk */
const idAt = (target: EventTarget) => {
  if (
    !(target instanceof Element) ||
    !target.closest('.react-flow__renderer') ||
    target.closest('[data-bubble]')
  )
    return ELSEWHERE;

  return target.closest<HTMLElement>('[data-id]')?.dataset.id;
};
/** on the zoom bar or a comment's mark, say: no press on the drawing */
const ELSEWHERE = '';

/** an arrow is as large as its way and what it joins */
const boxOf = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  routes: ReadonlyMap<string, Route>,
  id: string,
) => {
  const part = parts.get(id);
  if (!part || !isArrow(part)) return rects.get(id);
  const route = routes.get(id);

  return (
    route &&
    boundsOf([
      ...linesIn(route.corners),
      ...[ part.from, part.to ].flatMap((end) => rects.get(end) ?? []),
    ])
  );
};

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

/** words of 14 px are 12 px on screen */
const READABLE = 12 / 14;
const ZOOM_STEP = 1.25;
/** a press that moved this far, in screen px, is still a click */
const CLICK_SLOP = 4;

/** sections lie lowest, each over the one around it; then the arrows, then the parts */
const ARROWS = 1000;
const OVER_ARROWS = 2000;
const OVER_ALL = 3000;

const PAN_PX = 120;
const STEPS: Record<Way, readonly [number, number]> = {
  ArrowDown:  [ 0, PAN_PX ],
  ArrowLeft:  [ -PAN_PX, 0 ],
  ArrowRight: [ PAN_PX, 0 ],
  ArrowUp:    [ 0, -PAN_PX ],
};
const isWay = (key: string): key is Way => key in STEPS;

const partIn = (spot: CanvasSpot | undefined) =>
  spot && 'part' in spot ? spot.part : undefined;
const dotAt = ({ x, y }: Point): Rect => ({ h: 1, w: 1, x, y });

/** what a press means a comment for: a section is its title, and the room in it is an empty spot of it */
const spotAt = (
  rects: ReadonlyMap<string, Rect>,
  { x, y }: Point,
  id: string | undefined,
  isOnTitle: boolean,
): CanvasSpot => {
  const section =
    id !== undefined && kindOf(id) === 'section' && !isOnTitle ? id : undefined;
  if (id !== undefined && section === undefined) return { part: id };
  const corner = section === undefined ? undefined : rects.get(section);

  return {
    at: [ Math.round(x - (corner?.x ?? 0)), Math.round(y - (corner?.y ?? 0)) ],
    ...(section === undefined ? {} : { in: section }),
  };
};

type Press =
  | { id: string | undefined; isOnTitle: boolean; x: number; y: number }
  | undefined;

/** what he means with a press of the comment pointer, and where that was on the canvas */
export interface Pointed {
  at:   Point;
  spot: CanvasSpot;
}

interface DrawingProps {
  /** the line he writes a new comment in */
  line?:     (Pointed & { node: ReactNode }) | undefined;
  name:      string;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  onPoint?:  ((pointed: Pointed) => void) | undefined;
  parts:     Readonly<Record<string, CanvasPart>>;
  /** where a picture needs it: nothing but the drawing then, and it says when it is all there */
  picture?:  PictureView | undefined;
  /** the part the path names, which may be gone */
  selected?: string | undefined;
  /** what is said on it; a picture is free of it */
  talk?: {
    comments:    readonly CommentView[];
    openComment: number | undefined;
  };
}
