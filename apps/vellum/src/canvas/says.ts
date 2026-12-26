import {
  goneWith,
  groundsIn,
  layersIn,
  MOST_PARTS,
  rectsOf,
  seenWith,
} from '../../layout/index.ts';
import type { Stop } from '../../layout/index.ts';
import { isLevel, isPlaced, kindOf } from '../../wire/index.ts';
import type { Kind } from '../../wire/index.ts';
import type { Held } from '@/canvas/hand.ts';
import { isWithin } from '@/canvas/hand.ts';
import type { Parts } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';

/** what is said over the drawing of what his hand did, or could not */

export const titleOf = (file: Parts, id: string) => file.get(id)?.text || id;
/** he may put as much into a level as he likes, and hears when it is more than a look takes in */
const fullIn = (
  file: Parts,
  { id, in: level }: { id?: string; in: string | null | undefined },
) => {
  if (level === null || level === undefined || !isLevel(file.get(level)))
    return undefined;
  const others = [ ...file ].filter(
    ([ one, part ]) => one !== id && isPlaced(part) && part.in === level,
  ).length;

  return others < MOST_PARTS
    ? undefined
    : `${ titleOf(file, level) } holds ${ others + 1 } parts now, and one look takes in ${ MOST_PARTS }`;
};

/** how many went into the section he drew round them; else what a shape alone may fill */
export const saysDrawn = (
  file: Parts,
  shape: { in: string | undefined; takes: readonly string[] },
) => {
  const { length } = shape.takes;

  return length === 0
    ? fullIn(file, shape)
    : `${ length } ${ length === 1 ? 'part' : 'parts' } went into it`;
};

/** why a part he let go of went no further, or what is under it there: one that is covered whole looks as if it were deleted */
export const saysPut = (
  file: Parts,
  { rects }: Pick<Drawn, 'rects'>,
  held: Held,
  open: ReadonlySet<string>,
) => {
  if (held.resize?.stop) return STOPS[ held.resize.stop ];
  const was = rects.get(held.id);
  const part = file.get(held.id);
  if (!held.isPut || held.resize || !was || !isPlaced(part)) return undefined;
  // as the page draws it from now on: what is in it went along, and open levels may have made room
  const { in: _, ...bare } = part;
  const landed = new Map(file).set(held.id, {
    ...bare,
    at: held.at,
    ...(held.in !== null && { in: held.in }),
  });
  const { parts } = seenWith(landed, open, held.hold);
  const now = rectsOf(parts);
  const landing = now.get(held.id) ?? held.landing;
  const under = [ ...now ].filter(
    ([ id, rect ]) =>
      id !== held.id &&
      isWhole(rect, landing) &&
      // it lay there before
      !isWhole(rects.get(id) ?? rect, was) &&
      !isWithin(landed, id, held.id) &&
      !isWithin(landed, held.id, id),
  );
  // the ones it went into are where it lies anyway
  const isAround = (id: string) =>
    held.in !== null && (id === held.in || isWithin(file, held.in, id));
  const ids = new Set(under.flatMap(([ id ]) => (isAround(id) ? [] : [ id ])));
  // what stands in a covered section is that one's
  const covered = [ ...ids ].filter((id) => {
    const one = landed.get(id);

    return !(isPlaced(one) && one.in !== undefined && ids.has(one.in));
  });
  const { hidden = [], shown = [] } = Object.groupBy(
    covered,
    isDrawnOver(parts, now, held.id),
  );
  const lies = hidden.length > 0 && `it lies on ${ namesOf(file, hidden) }`;
  const isUnder =
    shown.length > 0 &&
    `${ namesOf(file, shown) } ${ shown.length > 1 ? 'lie' : 'lies' } on it now, not inside it`;

  return (
    [ lies, isUnder, fullIn(file, held) ].filter(Boolean).join('. ') || undefined
  );
};
/** a small part stands on a large one, whichever came last, and of two that lie as high the later one: the page draws it so, and this asks the same */
const isDrawnOver = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  held: string,
) => {
  const layers = layersIn(parts, rects, groundsIn(parts, rects));
  const order = [ ...rects.keys() ];
  const own = layers.get(held);
  const isOver = (id: string) => {
    // it is picked still, and what is no ground is drawn over all others then
    if (own === undefined) return false;
    const its = layers.get(id) ?? Infinity;

    return its === own ? order.indexOf(id) > order.indexOf(held) : its > own;
  };

  return (id: string) =>
    isOver(id) ? ('shown' as const) : ('hidden' as const);
};
const namesOf = (file: Parts, ids: readonly string[]) =>
  ids.length > 1 ? `${ ids.length } parts` : wordsOf(file, ids[ 0 ] ?? '');
const isWhole = (one: Rect, over: Rect) =>
  one.x >= over.x &&
  one.y >= over.y &&
  one.x + one.w <= over.x + over.w &&
  one.y + one.h <= over.y + over.h;
/** by its first line, or by its kind when it has none */
const wordsOf = (file: Parts, id: string) => {
  const words = firstLine(file.get(id)?.text ?? '');

  return words === '' ? `a ${ NAMES[ kindOf(id) ] }` : `«${ words }»`;
};
const NAMES = {
  arrow:   'arrow',
  board:   'design board',
  box:     'box',
  circle:  'circle',
  section: 'section',
  text:    'text',
} as const satisfies Record<Kind, string>;
const firstLine = (text: string) => {
  const [ words = '' ] = text.trim().split('\n');

  return words.length > 40 ? `${ words.slice(0, 40).trim() }…` : words;
};

/** why it goes no further */
export const STOPS = {
  inside: 'no smaller: what stands in it needs this room',
  title:  'no narrower: its title needs this room',
  words:  'no smaller: its words need this room',
} as const satisfies Record<Stop, string>;
export const saysDrag = (hasWords: boolean) =>
  `drag to draw over it${ hasWords ? ', or press it twice to write in it' : '' }`;
export const NOT_SAVED =
  'that section is not saved yet, and takes nothing until it is';
export const PART_NOT_SAVED =
  'that part is not saved yet, and nothing can hold to it until it is';
export const SEVERAL =
  'several arrows run as one here: open the part they lead into to write on one';
export const NOTHING_INSIDE = 'nothing inside';
export const NO_PANEL =
  'what you can set on it shows once it is in sight, with room beside it';
/** what went with a part he deleted, and the way back */
export const saysGone = (file: Parts, id: string) => {
  const gone = [ ...goneWith(new Map(file), id) ].filter((one) => one !== id);
  const arrows = gone.filter((one) => kindOf(one) === 'arrow').length;
  const parts = gone.length - arrows;
  const more = [
    ...(parts > 0 ? [ `${ parts } ${ parts === 1 ? 'part' : 'parts' } in it` ] : []),
    ...(arrows > 0 ? [ `${ arrows } ${ arrows === 1 ? 'arrow' : 'arrows' }` ] : []),
  ].join(' and ');

  return `deleted: ${ firstLine(file.get(id)?.text || id) }${ more && `, with ${ more }` }. ⌘Z brings it back`;
};
