import { EDGES, isArrow, isLoose } from '../../wire/index.ts';
import type { Arrow, EndPlace } from '../../wire/index.ts';
import {
  endAt,
  inFile,
  looseAt,
  NEAR_PX,
  NO_ARROW,
  placeAt,
  pointIn,
  wayOf,
  whyNone,
} from '@/blueprint/draw-arrow.ts';
import type { Moved } from '@/blueprint/hand.ts';
import type { Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';

export type End = 'from' | 'to';

/** what follows from an end of an arrow in his hand, worked out from the drawing at every move and never stored; none when the arrow is gone */
export const heldEnd = (
  drawn: Drawn,
  { at, end, id, isSticky, px }: EndInHand,
): HeldEnd | undefined => {
  const { parts, routes } = drawn;
  const arrow = parts.get(id);
  const route = routes.get(id);
  if (!arrow || !isArrow(arrow) || !route) return undefined;
  const other = arrow[ end === 'from' ? 'to' : 'from' ];
  const part = endAt(drawn, at, NEAR_PX * px, other);
  const isStill = part === undefined && isLoose(arrow[ end ]);
  const why = isStill ? undefined : whyNone(other, part);
  const taken = part === undefined || why ? undefined : part;
  const place =
    taken === undefined
      ? undefined
      : placeAt(drawn, taken, at, NEAR_PX * px, isSticky);
  if (taken !== undefined)
    return heldAt(drawn, arrow, { end, id, isSticky, place, taken });
  // it went nowhere yet, and goes on doing so elsewhere
  if (isStill)
    return heldAt(drawn, arrow, {
      end,
      id,
      isSticky: false,
      place:    undefined,
      taken:    looseAt(drawn, at),
    });

  return {
    end,
    id,
    moved: {
      rects:  new Map(),
      // over its other part there is no way to show, and it stays as it was
      routes: new Map([[ id, wayOf(drawn, arrow, { at, end }) ?? route ]]),
    },
    place:  undefined,
    points: { all: [], at: undefined },
    rect:   undefined,
    taken,
    why:    why && NO_ARROW[ why ],
  };
};

/** that end on this part, wherever his mouse or his keys say */
export const heldAt = (
  drawn: Drawn,
  arrow: Arrow,
  {
    end,
    id,
    isSticky,
    place,
    taken,
  }: Pick<HeldEnd, 'end' | 'id' | 'place'> & {
    isSticky: boolean;
    taken:    string;
  },
): HeldEnd => {
  const way =
    wayOf(drawn, endedOn(arrow, end, taken, place)) ?? drawn.routes.get(id);

  return {
    end,
    id,
    moved: {
      rects:  new Map(),
      routes: new Map(way ? [[ id, way ]] : []),
    },
    place,
    points: {
      all: isSticky
        ? STICKY.flatMap((one) => pointIn(drawn, taken, one) ?? [])
        : [],
      at: place && pointIn(drawn, taken, place),
    },
    rect: drawn.rects.get(taken),
    taken,
    why:  undefined,
  };
};

const endedOn = (
  arrow: Arrow,
  end: End,
  part: string,
  place: EndPlace | undefined,
): Arrow => ({ ...arrow, [ end ]: part, [ `${ end }At` ]: place });

/** it ends on a part in this closed level, and keeps its place there for when that is open */
export const isEndInside = (
  arrow: Arrow,
  { parts }: Drawn,
  { end, id, taken }: Pick<HeldEnd, 'end' | 'id' | 'taken'>,
) => {
  const seen = parts.get(id);

  return (
    seen !== undefined &&
    isArrow(seen) &&
    seen[ end ] === taken &&
    !isLoose(seen[ end ]) &&
    arrow[ end ] !== taken
  );
};

/** what of the arrow in the file is another one with that end; none when it is as it was. A place goes with its part always: an agent may have put the end on another one meanwhile */
export const setFor = (
  arrow: Arrow,
  drawn: Drawn,
  put: Pick<HeldEnd, 'end' | 'id' | 'place' | 'taken'>,
): EndSet | undefined => {
  const { end, place } = put;
  if (put.taken === undefined || isEndInside(arrow, drawn, put))
    return undefined;
  const taken = inFile(drawn, put.taken);
  const isThere = arrow[ end ] === taken;
  const its = end === 'from' ? arrow.fromAt : arrow.toAt;
  if (isThere && its === place) return undefined;

  return {
    [ end ]:          taken,
    [ `${ end }At` ]: place ?? null,
  };
};

/** the middle of each side, and its own */
const STICKY = [
  ...EDGES.map((edge): EndPlace => `${ edge } 50`),
  'centre',
] as const;

export type EndSet = Partial<
  Record<`${ End }At`, EndPlace | null> & Record<End, string>
>;

export interface EndInHand {
  /** where his mouse is, on the canvas */
  at:       Point;
  end:      End;
  /** the arrow */
  id:       string;
  /** ⇧ is down */
  isSticky: boolean;
  /** a px of the window, on the canvas */
  px:       number;
}

export interface HeldEnd {
  end:    End;
  id:     string;
  moved:  Moved;
  /** none: the layout picks it */
  place:  EndPlace | undefined;
  /** the very point it goes to, and the five it can stick to while ⇧ is down */
  points: { all: readonly Point[]; at: Point | undefined };
  /** of the part it would take */
  rect:   { h: number; w: number; x: number; y: number } | undefined;
  taken:  string | undefined;
  /** why it goes back */
  why:    string | undefined;
}
