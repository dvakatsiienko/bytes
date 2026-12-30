import {
  linesIn,
  rectsOf,
  routesAfter,
  routesOf,
  seenWith,
} from '../../layout/index.ts';
import type { Hold, Route, Seen } from '../../layout/index.ts';
import type { BlueprintSpot } from '../../wire/index.ts';
import { isArrow, kindOf } from '../../wire/index.ts';
import type { Parts } from '@/blueprint/place.ts';
import {
  boxOf,
  holdOf,
  isGrown,
  isPutElsewhere,
  middleOf,
  pointOf,
} from '@/blueprint/place.ts';
import { sheetsOf } from '@/blueprint/sheets.ts';
import type { Laid } from '@/blueprint/sheets.ts';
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
import type { Way } from '@/keys';

/**
 * The one owner of the view on a drawing: what he looks at and an event go in, what he looks at then and the moves of the view
 * come out. Nothing in it waits for a later event. An event of his moves the view; an edit of the drawing holds it on one part.
 */
export const lookAfter = (
  was: Looking,
  event: ViewEvent,
  scene: Scene,
  /** where the view stands right now, on its way maybe */
  at: View,
): Next => {
  const from = was.goal ?? at;
  const now = { ...was, scene };
  const goTo = (
    view: View,
    shown: Shown,
    more: Partial<Looking> = {},
  ): Next => ({
    looking: { ...now, ...more, goal: view, shown },
    moves:   [{ isGlide: true, view }],
  });
  const jumpTo = (view: View, shown = was.shown): Next => ({
    looking: { ...now, goal: view, shown },
    moves:   [{ isGlide: false, view }],
  });
  const stay = (more: Partial<Looking> = {}): Next => ({
    looking: { ...now, ...more },
    moves:   [],
  });
  const show = (
    how: Pick<Looking, 'isInPlace' | 'isPut'>,
    isGlide: boolean,
  ): Next => {
    const { isInPlace, isPut } = how;
    const view = viewOfTarget(scene, from, { isInPlace, isPut });
    if (!view) return stay({ isInPlace, isPut });

    return {
      looking: { ...now, goal: view, isInPlace, isPut, shown: 'part' },
      moves:   [{ isGlide, view }],
    };
  };

  switch (event.is) {
    case 'drawn':
      return afterEdit(now, was.scene, from, event.isHis);
    case 'opens':
    case 'closes':
      return afterLevel(now, was.scene, from, event.level);
    case 'shows':
      // the page leads to where he was before it came back, and he has his own place there
      return was.isBack ? stay({ isBack: undefined }) : show(event, true);
    case 'covers':
      // the card came over the part he looks at, or it went and the whole has all of the window again
      if (event.isCovered)
        return was.shown === 'part' ? show(was, true) : stay();

      return was.shown === 'all' ? goTo(wholeOf(scene), 'all') : stay();
    case 'sizes':
      if (was.shown === 'all') return jumpTo(wholeOf(scene));
      if (was.shown === 'awake' && was.awake)
        return jumpTo(fillView(was.awake.sheet, scene.free));

      // a part he let go of leaves the view where it is, as a place he found himself does
      if (was.shown === 'part') return show(was, false);

      // a window made much smaller may have nothing of it left in sight
      return isInSight(scene, from) ? stay() : jumpTo(wholeOf(scene), 'all');
    case 'fits':
      return goTo(wholeOf(scene), 'all');
    case 'zooms': {
      const { h, w } = scene.size;
      const scale = Math.min(
        MAX_SCALE,
        Math.max(
          MIN_SCALE,
          from.scale * (event.isIn ? ZOOM_STEP : 1 / ZOOM_STEP),
        ),
      );
      const ratio = scale / from.scale;

      return goTo(
        {
          scale,
          x: w / 2 - (w / 2 - from.x) * ratio,
          y: h / 2 - (h / 2 - from.y) * ratio,
        },
        'place',
      );
    }
    case 'pans': {
      const [ x, y ] = STEPS[ event.way ];

      return goTo({ scale: from.scale, x: from.x - x, y: from.y - y }, 'place');
    }
    case 'wakes': {
      const { screen } = event;
      const before =
        was.shown === 'awake' ? was.before : { shown: was.shown, view: from };

      return goTo(fillView(screen.sheet, scene.free), 'awake', {
        awake: screen,
        before,
      });
    }
    case 'leaves': {
      const { before } = was;
      const left = { awake: undefined, before: undefined };
      // a place he went to meanwhile is his
      if (!before || was.shown !== 'awake') return stay(left);

      // the window may be another size by now: what he had in sight comes back into it
      return goTo(
        before.shown === 'all'
          ? wholeOf(scene)
          : (before.shown === 'part' &&
              viewOfTarget(scene, before.view, was)) ||
              before.view,
        before.shown,
        left,
      );
    }
    case 'presses':
      // it stops a view that travels
      return stay({ goal: undefined });
    case 'clicks':
      // a hand that shook moved the drawing by a px or two: that is no place he went to
      return stay({ shown: event.shown });
    case 'moves':
      return stay({ goal: undefined, shown: 'place' });
    default:
      return event satisfies never;
  }
};

/** what he sees first: the part the path leads to, or all of it */
export const firstLook = (scene: Scene, isInPlace: boolean, picture?: View) => {
  const shown = picture ?? viewOfTarget(scene, undefined, { isInPlace: false });
  const view = shown ?? wholeOf(scene);
  const looking = {
    goal:     view,
    hadPlace: false,
    isInPlace,
    scene,
    shown:    shown ? ('part' as const) : ('all' as const),
  };

  return { looking, view };
};

/** what he sees as a page comes back: the whole, framed anew, or where he was; none when nothing of the drawing would be in his window */
export const lookBack = (
  scene: Scene,
  was:
    | {
        isPut?: boolean | undefined;
        shown:  Exclude<Shown, 'awake'>;
        view:   View;
      }
    | undefined,
) => {
  if (!was) return undefined;
  const view = was.shown === 'all' ? wholeOf(scene) : was.view;

  return isInSight(scene, view)
    ? {
        looking: {
          goal:      view,
          hadPlace:  was.shown === 'place',
          isBack:    true,
          isInPlace: true,
          isPut:     was.isPut,
          scene,
          shown:     was.shown,
        },
        view,
      }
    : undefined;
};

/** once this level is closed he is back at the whole he began with, but for a place he had found himself */
export const isWholeAgain = (
  { awake, hadPlace }: Looking,
  { hasOpen }: Pick<Scene, 'hasOpen'>,
) => !hasOpen && !hadPlace && !awake;

/** an agent changed the drawing, or another tab a level: what he looks at stays where he sees it */
const afterEdit = (
  now: Looking,
  last: Scene,
  from: View,
  isHis = false,
): Next => {
  const { scene } = now;
  const looking = { ...now, hadPlace: hadPlaceIn(now, last) };
  if (last.drawing !== scene.drawing) {
    // another one under the same name: nothing in it is what he looked at
    const { looking: fresh, view } = firstLook(scene, now.isInPlace);
    // the screen he is in stands over whatever is drawn
    if (now.awake)
      return {
        looking: {
          ...looking,
          before:   { shown: fresh.shown, view },
          hadPlace: false,
        },
        moves: [],
      };

    return { looking: fresh, moves: [{ isGlide: false, view }] };
  }
  if (last.rects === scene.rects) return { looking, moves: [] };
  if (last.rects.size === 0 && !now.awake) {
    // he sees what he drew himself; what an agent begins with may stand anywhere
    if (isHis) return { looking: { ...looking, shown: 'place' }, moves: [] };
    const { looking: fresh, view } = firstLook(scene, now.isInPlace);

    return { looking: fresh, moves: [{ isGlide: false, view }] };
  }
  const { awake, before } = now;
  if (awake) {
    if (!before) return { looking, moves: [] };
    // it stands over the drawing, where it was; the view he comes back to goes along
    const isPut =
      !scene.rects.has(awake.id) ||
      isPutElsewhere(last.file, scene.file, awake.id);
    const view = heldView(
      last,
      scene,
      before.view,
      isPut ? undefined : awake.id,
    );

    return {
      looking: {
        ...looking,
        before: {
          // fitted anew it would be another view: the drawing is larger or smaller now
          shown: before.shown === 'all' ? 'place' : before.shown,
          view:  view ?? before.view,
        },
      },
      moves: [],
    };
  }
  const view = heldView(last, scene, from, holdIn(last, scene, from));

  return view
    ? {
        looking: { ...looking, goal: view },
        moves:   [{ isGlide: false, view }],
      }
    : { looking, moves: [] };
};

/** he opened or closed a level: it stays where it is and comes into view, or all of the drawing does */
const afterLevel = (
  now: Looking,
  last: Scene,
  from: View,
  level: string | undefined,
): Next => {
  const { scene } = now;
  if (now.awake) return afterEdit(now, last, from);
  const looking = { ...now, hadPlace: hadPlaceIn(now, last) };
  const still = heldView(last, scene, from, level) ?? from;
  const rect = level === undefined ? undefined : scene.rects.get(level);
  const view = rect
    ? showPart(
        rect,
        scene.all,
        still,
        scene.free,
        Math.min(READABLE, fitOf(rect, scene.free)),
      )
    : wholeOf(scene);

  return {
    looking: { ...looking, goal: view ?? still, shown: rect ? 'part' : 'all' },
    moves:   [
      ...(still === from ? [] : [{ isGlide: false, view: still }]),
      ...(view ? [{ isGlide: true, view }] : []),
    ],
  };
};

/** he had a place of his own when the first of the levels that are open came open */
const hadPlaceIn = ({ hadPlace, scene, shown }: Looking, last: Scene) =>
  scene.hasOpen && !last.hasOpen ? shown === 'place' : hadPlace;

/** the part he writes on, has a comment open on or has picked, while it is in his window and the edit neither moved it nor put more into it */
const holdIn = (last: Scene, scene: Scene, { scale, x, y }: View) => {
  const { h, w } = last.size;

  return scene.holds.find((hold) => {
    const rect = last.rects.get(hold);

    return (
      rect !== undefined &&
      rect.x * scale + x < w &&
      (rect.x + rect.w) * scale + x > 0 &&
      rect.y * scale + y < h &&
      (rect.y + rect.h) * scale + y > 0 &&
      scene.rects.has(hold) &&
      !isGrown(hold, last.rects, scene.rects) &&
      !isPutElsewhere(last.file, scene.file, hold)
    );
  });
};

/** what holds the view for this spot, as it is drawn: an arrow stands where its ends do, so the first of them that can, does */
export const holdsOf = (
  file: Parts,
  seen: Seen,
  spot: BlueprintSpot | undefined,
) => {
  if (!spot) return [];
  const id = 'part' in spot ? spot.part : spot.in;
  if (id === undefined) return [];
  const part = file.get(id);

  return (part && isArrow(part) ? [ part.from, part.to ] : [ id ]).map(
    seen.drawnAs,
  );
};

/** the view in which this part, or the one nearest to its middle, stands where it stood; none when it does already */
const heldView = (
  last: Scene,
  scene: Scene,
  { scale, x, y }: View,
  part: string | undefined,
): View | undefined => {
  const { h, w } = last.size;
  const id =
    part ??
    holdOf(last, scene, {
      h: h / scale,
      w: w / scale,
      x: -x / scale,
      y: -y / scale,
    });
  const [ was, is ] = [ last.rects.get(id ?? ''), scene.rects.get(id ?? '') ];

  return was && is && (was.x !== is.x || was.y !== is.y)
    ? { scale, x: x + (was.x - is.x) * scale, y: y + (was.y - is.y) * scale }
    : undefined;
};

/** the window less the card with more about a part: beside it, or in a narrow window below */
export const freeIn = ({ h, w }: Size, isCovered = false): Size => {
  if (!isCovered) return { h, w };

  return isNarrow({ w })
    ? { h: Math.min(h * 0.53, Math.max(LEAST_PX, h * 0.68 - BELOW_PX)), w }
    : { h, w: w - ABOUT_PX };
};
/** the card stands below there */
export const isNarrow = ({ w }: Pick<Size, 'w'>) => w < NARROW;
/** with its air, in window px */
const ABOUT_PX = 336;
/** the buttons under the card (`card-beside.tsx`), less the air a view keeps by itself */
const BELOW_PX = 132;
/** a phone on its side is too low for both */
const LEAST_PX = 200;
const NARROW = 768;

const isInSight = ({ rects, size }: Scene, { scale, x, y }: View) =>
  rects.size === 0 ||
  [ ...rects.values() ].some(
    (rect) =>
      rect.x * scale + x < size.w &&
      (rect.x + rect.w) * scale + x > 0 &&
      rect.y * scale + y < size.h &&
      (rect.y + rect.h) * scale + y > 0,
  );

const wholeOf = ({ all, free }: Scene) => frameDrawing(all, free);

/** the view that shows what the path leads to; none when it is in sight, or is not there */
const viewOfTarget = (
  { all, free, target }: Scene,
  from: View | undefined,
  { isInPlace, isPut }: Pick<Looking, 'isInPlace' | 'isPut'>,
) =>
  target
    ? showPart(
        target.rect,
        all,
        from,
        free,
        // pressed on the drawing: he sees it already, so his zoom stays
        from && isInPlace ? from.scale : target.least,
        isPut,
      )
    : null;

/** the drawing with these levels open, all worked out; asked for a press and then to draw it, it is the same one */
export const drawnWith = (
  file: Parts,
  open: ReadonlySet<string>,
  /** what stands aside does so as it did after each edit of his */
  held?: Hold,
  /** he drags a part of it, so its arrows are worked out once he lets go */
  isInHand = false,
  /** in a picture all else stands aside for an open level: it has to show what lies under one too */
  isAside = false,
): Drawn => {
  const levels = [ ...open ].toSorted().join(' ');
  if (
    lastDrawn?.file === file &&
    lastDrawn.levels === levels &&
    lastDrawn.held === held &&
    (isInHand || !lastDrawn.isRough)
  )
    return lastDrawn.drawn;
  const seen = seenWith(file, open, held, undefined, !isAside);
  const { parts } = seen;
  const rects = rectsOf(parts);
  const last = isInHand || !lastDrawn?.isRough ? lastDrawn?.laid : undefined;
  const { grounds, laid, routes, sheetOf, sheets } = sheetsOf(
    file,
    isAside ? NONE : open,
    seen,
    rects,
    (at, its, itsRects) => {
      const was = last?.[ at ];

      return was
        ? routesAfter(was, its, itsRects, isInHand)
        : routesOf(its, itsRects);
    },
  );
  // an arrow and its words may stand past the outermost part
  const all = boundsOf([
    ...rects.values(),
    ...[ ...routes.values() ].flatMap(({ corners, words }) => [
      ...linesIn(corners),
      ...(words ? [ words ] : []),
    ]),
  ]);
  const drawn = {
    all,
    grounds,
    near: sheets.at(-1) as Sheet,
    parts,
    rects,
    routes,
    seen,
    sheetOf,
    sheets,
  };
  lastDrawn = {
    drawn,
    file,
    held,
    isRough:
      isInHand &&
      (lastDrawn?.isRough ||
        laid.some((one, at) => one.routes !== lastDrawn?.laid[ at ]?.routes)),
    laid,
    levels,
  };

  return drawn;
};
let lastDrawn:
  | {
      drawn:   Drawn;
      file:    Parts;
      held:    Hold | undefined;
      /** an arrow in it went the direct way, for he held a part */
      isRough: boolean;
      laid:    readonly Laid[];
      levels:  string;
    }
  | undefined;

/** what the path leads to as the view shows it: where it is, and how large it has to be at least */
export const targetIn = (
  { parts, rects, routes, seen }: Drawn,
  spot: BlueprintSpot | undefined,
  free: Size,
): Target | undefined => {
  if (!spot) return undefined;
  if (!('part' in spot)) {
    const point = pointOf(rects, seen, spot);

    return point && { least: READABLE, rect: { ...point, h: 1, w: 1 } };
  }
  const part = seen.drawnAs(spot.part);
  const rect = boxOf(parts, rects, routes, part);
  if (!rect) return undefined;
  const kind = kindOf(part);
  const whole = fitOf(rect, free);
  // too long to be seen whole: its longest piece, by the middle
  if (kind === 'arrow' && whole < MIN_SCALE) {
    const middle = middleOf(routes.get(part));

    return {
      least: READABLE,
      rect:  middle ? { ...middle, h: 1, w: 1 } : rect,
    };
  }

  // a section and an arrow come as large as the window lets all of them be, their words may stay small
  return {
    least:
      kind === 'arrow' || kind === 'section'
        ? Math.min(READABLE, whole)
        : READABLE,
    rect,
  };
};

const NONE: ReadonlySet<string> = new Set();

/** words of 14 px are 12 px in the window */
export const READABLE = 12 / 14;
const ZOOM_STEP = 1.25;
const PAN_PX = 120;
const STEPS: Record<Way, readonly [number, number]> = {
  ArrowDown:  [ 0, PAN_PX ],
  ArrowLeft:  [ -PAN_PX, 0 ],
  ArrowRight: [ PAN_PX, 0 ],
  ArrowUp:    [ 0, -PAN_PX ],
};

/** what the view was last put on: all of the drawing, a screen that runs, a part, or a place he found himself */
export type Shown = 'all' | 'awake' | 'part' | 'place';

export interface Looking {
  awake?:    AwakeScreen | undefined;
  /** his place before he woke a screen: he is back there once it is let go */
  before?:   { shown: Exclude<Shown, 'awake'>; view: View } | undefined;
  /** where the view travels to, or stands: what comes on the way counts from there; none once his hand moved it */
  goal?:     View | undefined;
  hadPlace:  boolean;
  /** the page came back, and has not told yet what its path leads to */
  isBack?:   boolean | undefined;
  /** what the path leads to was pressed on the drawing */
  isInPlace: boolean;
  /** he let go of it there with his own hand: of one larger than the window he saw a piece, and that is enough */
  isPut?:    boolean | undefined;
  /** what he saw last */
  scene:     Scene;
  shown:     Shown;
}

export type ViewEvent =
  | { screen: AwakeScreen; is: 'wakes' }
  | { is: 'clicks'; shown: Shown }
  | { is: 'closes'; level: string | undefined }
  | { is: 'covers'; isCovered: boolean }
  /** the drawing is another than it was, by whoever */
  | { is: 'drawn'; isHis?: boolean }
  | { is: 'fits' | 'leaves' | 'moves' | 'presses' | 'sizes' }
  | { is: 'opens'; level: string }
  | { is: 'pans'; way: Way }
  | { is: 'shows'; isInPlace: boolean; isPut?: boolean }
  | { is: 'zooms'; isIn: boolean };

interface Next {
  looking: Looking;
  /** one after another, at once */
  moves:   readonly { isGlide: boolean; view: View }[];
}

interface AwakeScreen {
  id:    string;
  sheet: Rect;
}

/** the drawing under all, or an open level that lies over it with what it holds */
export interface Sheet extends Pick<Drawn, 'grounds' | 'rects' | 'routes'> {
  level?: string | undefined;
}

/** a drawing with some of its levels open */
export interface Drawn {
  /** the box round all of it */
  all:     Rect;
  /** the parts others stand on, a page he drew as a box, say */
  grounds: ReadonlySet<string>;
  /** the sheet on top: what he can take hold of, for a press beside it closes it */
  near:    Sheet;
  parts:   Parts;
  rects:   ReadonlyMap<string, Rect>;
  routes:  ReadonlyMap<string, Route>;
  seen:    Seen;
  /** the sheet a part or an arrow lies on, the lowest is 0 */
  sheetOf: (id: string) => number;
  sheets:  readonly Sheet[];
}

export interface Scene extends Pick<Drawn, 'all' | 'rects'> {
  /** which of the drawings that had this name it is */
  drawing: number;
  file:    Parts;
  /** the window less what stands over it beside the picked part */
  free:    Size;
  hasOpen: boolean;
  /** what stands for the part he writes on, has a comment open on or has picked: see `holdsOf` */
  holds:   readonly string[];
  size:    Size;
  target?: Target | undefined;
}

interface Target {
  least: number;
  rect:  Rect;
}
