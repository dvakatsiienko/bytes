import { groundsIn, layersIn, rectsOf, seenOver } from '../../layout/index.ts';
import type { Stop } from '../../layout/index.ts';
import { isPlaced, isWithin, kindOf } from '../../wire/index.ts';
import type { Kind } from '../../wire/index.ts';
import type { Held } from '@/blueprint/hand.ts';
import type { Parts } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import { hintOf } from '@/keys/table.ts';

/** what is said over the drawing of what his hand did, or could not */

/** why a part he let go of went no further, or what is under it there: one that is covered whole looks as if it were deleted */
export const saysPut = (
  file: Parts,
  { rects, sheetOf }: Pick<Drawn, 'rects' | 'sheetOf'>,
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
  const { parts } = seenOver(landed, open, held.hold);
  /** what an open level covers says nothing of what is put in it */
  const sheet = held.in === null ? 0 : sheetOf(held.in);
  const now = rectsOf(parts);
  const landing = now.get(held.id) ?? held.landing;
  const under = [ ...now ].filter(
    ([ id, rect ]) =>
      id !== held.id &&
      sheetOf(id) === sheet &&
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

  return [ lies, isUnder ].filter(Boolean).join('. ') || undefined;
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
  screen:  'screen of a design',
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
  inside: 'its parts need this room',
  title:  'its title needs this room',
  words:  'no smaller: its words need this room',
} as const satisfies Record<Stop, string>;
export const saysDrag = (hasWords: boolean) =>
  `drag to draw over it${ hasWords ? ', or press it twice to write in it' : '' }`;
/** of ⌘D with nothing but an arrow picked */
export const ARROW_ALONE =
  'an arrow goes with the two parts it joins: pick those';
export const saysCut = () =>
  `cut: ${ hintOf('paste') } puts it under your mouse, ${ hintOf('back') } leaves it here`;
export const COPIED_ELSEWHERE =
  'that copy stayed on the page it was made on: copy it here';
export const CLOSED = 'closed: open it first';
export const NOT_SAVED = 'section not saved yet';
export const PART_NOT_SAVED = 'part not saved yet';
export const STEP_NOT_SAVED =
  'your step back is not saved yet: do this again once it is';
/** several arrows run as one there */
export const SEVERAL = 'open that part first';
export const NO_PANEL = 'no room: zoom out';
