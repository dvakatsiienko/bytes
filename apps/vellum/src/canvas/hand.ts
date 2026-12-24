import { landingOf, levelsAround, routesOf } from '../../layout/index.ts';
import type { Hold, Route } from '../../layout/index.ts';
import { isArrow, isLevel, isPlaced, kindOf } from '../../wire/index.ts';
import type { CanvasPart } from '../../wire/index.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';

/**
 * The part he holds, by mouse or by keys: where it is drawn, the place it will take, and what comes along. Worked out
 * from the drawing as it is this moment, so what an agent does meanwhile goes round his hand. None once it can't be held:
 * it is gone, or away in a level that was closed.
 */
export const heldIn = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { corner, id }: Hand,
): Held | undefined => {
  const [ part, rect ] = [ file.get(id), drawn.rects.get(id) ];
  if (!isPlaced(part) || !rect) return undefined;
  const around = part.in === undefined ? DESK : drawn.rects.get(part.in);
  if (!around || levelsAround(file, id).some((level) => !open.has(level)))
    return undefined;
  const at = [
    nearGrid(corner.x - around.x),
    nearGrid(corner.y - around.y),
  ] as const;
  const {
    at: place,
    hold,
    seen,
  } = landingOf(
    file,
    open,
    {
      at:      [ ...at ],
      id,
      section: part.in,
      size:    drawnSize(drawn.parts.get(id)) ?? part.size,
    },
    drawn.seen,
  );

  return {
    at:      place,
    hold,
    id,
    in:      part.in ?? null,
    isPut:   place[ 0 ] !== part.at[ 0 ] || place[ 1 ] !== part.at[ 1 ],
    landing: {
      ...rect,
      x: around.x + seen.at[ 0 ],
      y: around.y + seen.at[ 1 ],
    },
    rect: { ...rect, x: around.x + at[ 0 ], y: around.y + at[ 1 ] },
  };
};
const DESK = { x: 0, y: 0 };

/** on the grid all parts stand on: the nearest place, not the next one */
const nearGrid = (at: number) => Math.round(at / GRID) * GRID;
export const GRID = 4;

const drawnSize = (part: CanvasPart | undefined) =>
  isPlaced(part) ? part.size : undefined;

/** the drawing while he holds a part: that one, all that stands in it and their own arrows are elsewhere, and nothing else is */
export const drawnHeld = (
  { parts, rects, routes }: Drawn,
  { id, rect }: Held,
): Moved => {
  const was = rects.get(id) as Rect;
  const [ x, y ] = [ rect.x - was.x, rect.y - was.y ];
  const along = new Set(
    [ ...rects.keys() ].filter((one) => one === id || isWithin(parts, one, id)),
  );
  const movedRects = new Map(
    [ ...along ].map((one) => {
      const from = rects.get(one) as Rect;

      return [ one, { ...from, x: from.x + x, y: from.y + y }] as const;
    }),
  );
  const movedRoutes = new Map<string, Route>();
  /** the arrows that leave it, and what they end on: each takes the direct way until he lets go */
  const few = new Map<string, CanvasPart>();
  const fewRects = new Map<string, Rect>();

  for (const [ one, part ] of parts) {
    if (!isArrow(part)) continue;
    const ends = [ part.from, part.to ];
    const held = ends.filter((end) => along.has(end)).length;
    const route = routes.get(one);
    if (held === 0 || !route) continue;
    if (held === 2) {
      movedRoutes.set(one, {
        ...route,
        corners: route.corners.map((corner) => ({
          x: corner.x + x,
          y: corner.y + y,
        })),
        ...(route.words && {
          words: {
            ...route.words,
            x: route.words.x + x,
            y: route.words.y + y,
          },
        }),
      });
      continue;
    }
    few.set(one, part);

    for (const end of ends) {
      const [ other, at ] = [
        parts.get(end),
        movedRects.get(end) ?? rects.get(end),
      ];
      if (!other || !at) continue;
      few.set(end, other);
      fewRects.set(end, at);
    }
  }

  for (const [ one, route ] of routesOf(few, fewRects, true))
    movedRoutes.set(one, route);

  return { rects: movedRects, routes: movedRoutes };
};

const isWithin = (parts: Parts, id: string, section: string) => {
  for (let part = parts.get(id); isPlaced(part) && part.in !== undefined;) {
    if (part.in === section) return true;
    part = parts.get(part.in);
  }

  return false;
};

/** a section he sees into is held by its title and its edge, for a drag in its room moves the desk; all else anywhere */
export const canHold = (
  file: Parts,
  open: ReadonlySet<string>,
  id: string,
  isOnRim: boolean,
) => {
  const part = file.get(id);

  return (
    isPlaced(part) &&
    (kindOf(id) !== 'section' || isOnRim || (isLevel(part) && !open.has(id)))
  );
};

/** how far the place it will take is from where he holds it, on the canvas */
export const apart = ({ landing, rect }: Held) =>
  Math.hypot(landing.x - rect.x, landing.y - rect.y);

/** what he does with it, and all that is kept of it: the rest follows from the drawing */
export interface Hand {
  /** where he holds its corner, on the canvas */
  corner:  Point;
  /** which of the drawings that had this name he took it from */
  drawing: number;
  id:      string;
}

export interface Held {
  /** its place in the file once he lets go */
  at:      [number, number];
  /** how all else stands aside for the open levels, now and then */
  hold:    Hold;
  id:      string;
  /** what `at` counts from: an agent may put the part elsewhere before the edit lands */
  in:      string | null;
  /** that is another one than it has */
  isPut:   boolean;
  /** where he will see it then */
  landing: Rect;
  /** where he sees it now */
  rect:    Rect;
}

/** what is elsewhere while he holds a part */
export interface Moved {
  rects:  ReadonlyMap<string, Rect>;
  routes: ReadonlyMap<string, Route>;
}
