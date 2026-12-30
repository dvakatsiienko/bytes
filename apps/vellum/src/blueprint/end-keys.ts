import {
  endRect,
  NOWHERE,
  placeNear,
  roundnessOf,
} from '../../layout/index.ts';
import { isArrow, isLoose, readPlace } from '../../wire/index.ts';
import type { Edge, EndPlace } from '../../wire/index.ts';
import { heldAt } from '@/blueprint/arrow-ends.ts';
import type { End, HeldEnd } from '@/blueprint/arrow-ends.ts';
import { GRID } from '@/blueprint/hand.ts';
import { nameOf, partBeside } from '@/blueprint/place.ts';
import type { Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import type { EndMove, Way } from '@/keys';

/** an end of an arrow moved by keys alone: what each press makes of where it is, and how that is told to somebody who can't see it */

export const heldByKeys = (
  drawn: Drawn,
  { end, id, isSticky, place, taken }: EndByKeys,
): HeldEnd | undefined => {
  const arrow = drawn.parts.get(id);

  return arrow && isArrow(arrow) && drawn.rects.has(taken)
    ? heldAt(drawn, arrow, { end, id, isSticky, place, taken })
    : undefined;
};

/** none when that way leads nowhere. `at`: where the line touches the part now, whoever picked that */
export const endAfter = (
  drawn: Drawn,
  now: EndByKeys,
  at: Point,
  does: EndMove,
  way: Way,
): EndByKeys | undefined => {
  const { end, id, place, taken } = now;
  const arrow = drawn.parts.get(id);
  const rect = endRect(drawn.rects, taken);
  if (!arrow || !isArrow(arrow) || !rect) return undefined;
  if (does === 'toPart') {
    // what an open level covers is no part he sees
    const others = new Map(drawn.near.rects).set(taken, rect);
    others.delete(arrow[ end === 'from' ? 'to' : 'from' ]);
    const next = partBeside(others, taken, way);

    return next === undefined
      ? undefined
      : {
          ...now,
          isSticky: false,
          // a place on one part says nothing of another; back on its own it is as it was
          place:    next === arrow[ end ] ? arrow[ `${ end }At` ] : undefined,
          taken:    next,
        };
  }
  // a spot has no outline to go along
  if (isLoose(taken)) return undefined;
  const shown = placeNear(rect, roundnessOf(drawn.parts, taken), at).place;
  if (does === 'alongOutline')
    return {
      ...now,
      isSticky: false,
      place:    placeBeside(
        rect,
        place === undefined || place === 'centre' ? shown : place,
        way,
      ),
    };
  const read = readPlace(place ?? shown);
  const isBehind = read.is === 'edge' && read.edge === AHEAD[ BACK[ way ] ];

  return {
    ...now,
    isSticky: true,
    place:    isBehind ? 'centre' : `${ AHEAD[ way ] } 50`,
  };
};

/** one step along the outline that brings it further that way: on a side that lies across, round the nearer corner */
export const placeBeside = (
  { h, w }: Pick<Rect, 'h' | 'w'>,
  place: EndPlace,
  way: Way,
): EndPlace => {
  const read = readPlace(place);
  if (read.is === 'centre' || read.edge === AHEAD[ way ]) return place;
  const { edge, share } = read;
  const isFlat = edge === 'top' || edge === 'bottom';
  const isOn = way === 'ArrowRight' || way === 'ArrowDown';
  const isAlong = isFlat === (way === 'ArrowLeft' || way === 'ArrowRight');
  const goal = (isAlong ? isOn : share >= 50) ? 100 : 0;
  if (isAlong || share !== goal) {
    const by = stepOn(isFlat ? w : h);
    const next =
      goal === 0 ? Math.max(0, share - by) : Math.min(100, share + by);

    return `${ edge } ${ next }`;
  }
  const by = stepOn(isFlat ? h : w);
  const [ first, last ]: readonly [Edge, Edge] = isFlat
    ? [ 'left', 'right' ]
    : [ 'top', 'bottom' ];

  return `${ goal === 0 ? first : last } ${ isOn ? by : 100 - by }`;
};
/** in percent of a side: two steps of the grid, so a held key gets round a part in a few seconds */
const stepOn = (side: number) =>
  Math.min(50, Math.max(1, Math.round((200 * GRID) / side)));

const AHEAD = {
  ArrowDown:  'bottom',
  ArrowLeft:  'left',
  ArrowRight: 'right',
  ArrowUp:    'top',
} as const satisfies Record<Way, Edge>;
const BACK = {
  ArrowDown:  'ArrowUp',
  ArrowLeft:  'ArrowRight',
  ArrowRight: 'ArrowLeft',
  ArrowUp:    'ArrowDown',
} as const satisfies Record<Way, Way>;

/** which end it is, on which part and where on it */
export const saysEnd = (
  { parts, rects }: Drawn,
  { end, id, place, taken }: Omit<EndByKeys, 'isSticky'>,
  at: Point,
  isHeld: boolean,
) => {
  const named = `${ end === 'from' ? 'start' : 'end' } of ${ id }`;
  if (isLoose(taken)) return `${ named }, ${ NOWHERE }`;
  const rect = rects.get(taken);
  if (!rect) return '';
  const shown = placeNear(rect, roundnessOf(parts, taken), at).place;
  const where =
    place === undefined
      ? `vellum picks the place, the ${ shown.split(' ')[ 0 ] } side now`
      : saysPlace(place);

  return `${ named }, on ${ nameOf(parts, taken) }, ${ where }${ isHeld ? '. enter keeps it, escape puts it back' : '' }`;
};
const saysPlace = (place: EndPlace) => {
  const read = readPlace(place);
  if (read.is === 'centre') return 'aimed at its centre';
  const { edge, share } = read;
  if (share === 50) return `the middle of its ${ edge } side`;

  return `its ${ edge } side, ${ share } percent from the ${ edge === 'top' || edge === 'bottom' ? 'left' : 'top' }`;
};

/** where his keys have put it so far, in no file yet */
export interface EndByKeys {
  end:      End;
  /** the arrow */
  id:       string;
  /** it goes from one of the five points to the next */
  isSticky: boolean;
  place:    EndPlace | undefined;
  taken:    string;
}
