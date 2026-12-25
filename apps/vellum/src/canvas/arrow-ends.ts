import { EDGES, isArrow } from '../../wire/index.ts';
import type { Arrow, EndPlace } from '../../wire/index.ts';
import {
  endAt,
  NEAR_PX,
  NO_ARROW,
  placeAt,
  pointIn,
  wayOf,
  whyNone,
} from '@/canvas/draw-arrow.ts';
import type { Moved } from '@/canvas/hand.ts';
import type { Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';

export type End = 'from' | 'to';

/** what follows from an end of an arrow in his hand, worked out from the drawing at every move and never stored; none when the arrow is gone */
export const heldEnd = (
  drawn: Drawn,
  { at, end, id, isSticky, px }: EndInHand,
): HeldEnd | undefined => {
  const { parts, rects, routes } = drawn;
  const arrow = parts.get(id);
  const route = routes.get(id);
  if (!arrow || !isArrow(arrow) || !route) return undefined;
  const other = arrow[ end === 'from' ? 'to' : 'from' ];
  const part = endAt(drawn, at, NEAR_PX * px, other);
  const why = whyNone(other, part);
  const taken = part === undefined || why ? undefined : part;
  const place =
    taken === undefined
      ? undefined
      : placeAt(drawn, taken, at, NEAR_PX * px, isSticky);
  const way =
    taken === undefined
      ? wayOf(drawn, arrow, { at, end })
      : wayOf(drawn, endedOn(arrow, end, taken, place));

  return {
    end,
    id,
    moved: {
      rects:  new Map(),
      // over its other part there is no way to show, and it stays as it was
      routes: new Map([[ id, way ?? route ]]),
    },
    place,
    points: {
      at:
        taken === undefined || place === undefined
          ? undefined
          : pointIn(drawn, taken, place),
      all:
        isSticky && taken !== undefined
          ? STICKY.flatMap((one) => pointIn(drawn, taken, one) ?? [])
          : [],
    },
    rect: taken === undefined ? undefined : rects.get(taken),
    taken,
    why:  why && `back where it was: ${ NO_ARROW[ why ].replace('no arrow: ', '') }`,
  };
};

const endedOn = (
  arrow: Arrow,
  end: End,
  part: string,
  place: EndPlace | undefined,
): Arrow => ({ ...arrow, [ end ]: part, [ `${ end }At` ]: place });

/** what of the arrow in the file is another one with that end; none when it is as it was */
export const setFor = (
  arrow: Arrow,
  { end, place, taken }: Pick<HeldEnd, 'end' | 'place' | 'taken'>,
): EndSet | undefined => {
  if (taken === undefined) return undefined;
  const isThere = arrow[ end ] === taken;
  const its = end === 'from' ? arrow.fromAt : arrow.toAt;
  if (isThere && its === place) return undefined;

  return {
    ...(isThere ? {} : { [ end ]: taken }),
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
  /** a px of the screen, on the canvas */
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
