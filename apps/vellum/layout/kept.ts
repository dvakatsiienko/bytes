import { isPlaced } from '../wire/index.ts';
import type { CanvasPart, Placed } from '../wire/index.ts';

/** what a hand put in its place stays there: which parts that holds, for a tidy, a level that stops being one and what a refusal says */

/** the pinned parts that keep one where it is: itself, and all in it, since a section that moved would take them along */
export const pinsOf = (parts: Parts, inside = insides(parts)) => {
  const pins = (id: string): string[] => {
    const part = parts.get(id);

    return [
      ...(isPlaced(part) && part.pin === true ? [ id ] : []),
      ...(inside.get(id) ?? []).flatMap(([ one ]) => pins(one)),
    ];
  };

  return pins;
};

/** what gives the room that these parts hold: a pin is taken off the part that has it, and not off the section round it. `isAll`: each of them stands in the way by itself, so one alone gives no room */
export const wayOut = (parts: Parts, ids: readonly string[], isAll = false) => {
  const pins = pinsOf(parts);
  const isRound = (id: string) =>
    ids.some((one) => one !== id && isAround(parts, one, id));
  const held = ids.filter((id) => pins(id).length > 0 && !isRound(id));
  const frees = held.map((id) => {
    const own = pins(id);
    const inner = own.filter((one) => one !== id).join(' and ');
    if (inner === '') return id;

    return own.length > inner.split(' and ').length
      ? `${ id } and ${ inner } in it`
      : `${ inner } in ${ id }`;
  });

  const [ only ] = held;
  const isAlone = held.length === 1;

  const move = isAlone ? only : isAll ? 'them all' : 'one of them';
  const free =
    isAlone && frees[ 0 ] === only
      ? 'it'
      : frees.join(isAll ? ', and ' : ', or ');

  return `what a hand put in its place stays there: move ${ move }, or free ${ free }`;
};

const isAround = (parts: Parts, id: string, section: string) => {
  let part = parts.get(id);

  while (isPlaced(part) && part.in !== undefined) {
    if (part.in === section) return true;
    part = parts.get(part.in);
  }

  return false;
};

/** what sits in each section, and in none */
export const insides = (parts: Parts) => {
  const inside: Inside = new Map();

  for (const [ id, part ] of parts) {
    if (!isPlaced(part)) continue;
    const own = inside.get(part.in);
    if (own) own.push([ id, part ]);
    else inside.set(part.in, [[ id, part ]]);
  }

  return inside;
};

export type Named = readonly [id: string, part: Placed];
type Parts = ReadonlyMap<string, CanvasPart>;
type Inside = Map<string | undefined, Named[]>;
