import { z } from 'zod';

/**
 * Where on its part an arrow ends: on a side and how far along it, in percent from its left or its top, or at the true middle, which the
 * line aims at and stops at the outline. A share of the part and no point on the desk, so it stays right however the part moves and
 * grows. With none the layout picks the end anew each time.
 */

export const EDGES = [ 'top', 'right', 'bottom', 'left' ] as const;
export type Edge = (typeof EDGES)[ number ];
export type EndPlace = 'centre' | `${ Edge } ${ number }`;

const PLACE = new RegExp(
  `^(?:centre|(?:${ EDGES.join('|') }) (?:\\d|[1-9]\\d|100))$`,
  'u',
);
const isEndPlace = (text: string): text is EndPlace => PLACE.test(text);
export const endPlace = z.custom<EndPlace>(
  (text) => typeof text === 'string' && isEndPlace(text),
  { error: 'is no place on a part: «right 25», «top 50» or «centre»' },
);

export const readPlace = (place: EndPlace): PlaceRead => {
  if (place === 'centre') return { is: 'centre' };
  const [ edge, share ] = place.split(' ');

  return { edge: edge as Edge, is: 'edge', share: Number(share) };
};
type PlaceRead = { edge: Edge; is: 'edge'; share: number } | { is: 'centre' };

/** as an agent writes and reads it: `b1.right25`, `b1.top` for its middle, `b1.centre`; the part alone with none */
export const endWord = (part: string, place: EndPlace | undefined) =>
  place === undefined
    ? part
    : `${ part }.${ place.replace(' 50', '').replace(' ', '') }`;

/** a part and the place behind its last dot, if there is a dot at all; `at` is none for a word that is no place */
export const readEndWord = (
  word: string,
): { at: EndPlace | undefined; part: string; said: string } | undefined => {
  const { part, said } =
    (AT_END.exec(word) ?? /^(?<part>.+)\.(?<said>[^.]*)$/u.exec(word))
      ?.groups ?? {};
  if (part === undefined || said === undefined) return undefined;
  const at = said.replace(
    /^(?<edge>[a-z]+?)(?<share>\d*)$/u,
    (_all, edge: string, share: string) =>
      edge === 'centre' && share === '' ? edge : `${ edge } ${ share || '50' }`,
  );

  return { at: isEndPlace(at) ? at : undefined, part, said };
};
/** a side with any number behind it, `right12.5` too, so what is wrong with it can be said */
const AT_END = new RegExp(
  `^(?<part>.+)\\.(?<said>(?:${ EDGES.join('|') }) ?[\\d.,]+%?)$`,
  'u',
);
export const noPlace = (part: string, said: string) =>
  `«${ said }» is no place on ${ part }: an arrow ends on a side and how far along it, in whole percent, like ${ part }.right25 or ${ part }.top, or on ${ part }.centre`;
