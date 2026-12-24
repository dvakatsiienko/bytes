import { goneWith, MOST_PARTS } from '../../layout/index.ts';
import type { Stop } from '../../layout/index.ts';
import { isLevel, isPlaced, kindOf } from '../../wire/index.ts';
import type { Parts } from '@/canvas/place.ts';

/** what is said over the drawing of what his hand did, or could not */

export const titleOf = (file: Parts, id: string) => file.get(id)?.text || id;
/** he may put as much into a level as he likes, and hears when it is more than a look takes in */
export const fullIn = (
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

/** why it goes no further */
export const STOPS = {
  inside: 'no smaller: what stands in it needs this room',
  title:  'no narrower: its title needs this room',
  words:  'no smaller: its words need this room',
} as const satisfies Record<Stop, string>;
export const NOT_SAVED =
  'that section is not saved yet, and takes nothing until it is';
export const PART_NOT_SAVED =
  'that part is not saved yet, and nothing can hold to it until it is';
export const SEVERAL =
  'several arrows run as one here: open the part they lead into to write on one';
export const NOTHING_INSIDE = 'nothing inside';
/** what went with a part he deleted, and the way back */
export const saysGone = (file: Parts, id: string) => {
  const gone = [ ...goneWith(new Map(file), id) ].filter((one) => one !== id);
  const arrows = gone.filter((one) => kindOf(one) === 'arrow').length;
  const parts = gone.length - arrows;
  const more = [
    ...(parts > 0 ? [ `${ parts } ${ parts === 1 ? 'part' : 'parts' } in it` ] : []),
    ...(arrows > 0 ? [ `${ arrows } ${ arrows === 1 ? 'arrow' : 'arrows' }` ] : []),
  ].join(' and ');
  const [ words = '' ] = (file.get(id)?.text || id).split('\n');

  return `deleted: ${ words.length > 40 ? `${ words.slice(0, 40).trim() }…` : words }${ more && `, with ${ more }` }. ⌘Z brings it back`;
};
