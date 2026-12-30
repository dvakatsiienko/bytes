import {
  isArrow,
  isLoose,
  isPlaced,
  isWithin,
  kindOf,
  leansOn,
} from '../wire/index.ts';
import type { Arrow, BlueprintPart } from '../wire/index.ts';
import { endRect, rectsOf } from './arrows.ts';
import type { Rect } from './arrows.ts';
import { floorsIn, isStandingOn } from './grounds.ts';
import { isCutAt } from './part-size.ts';
import {
  areFork,
  edgesOf,
  isAlong,
  isOn,
  isOneSide,
  linesIn,
  routesOf,
  titleOf,
  WIDEST_WORDS,
} from './routes.ts';
import type { Route } from './routes.ts';

/**
 * What reads badly in a drawing, each fault by its name and its parts. The layout saves nothing while one is left; an edit
 * by hand is never refused for one, it is only told.
 */
export const faultsOf = (
  parts: Parts,
  routes: ReadonlyMap<string, Route> = routesOf(parts),
): Fault[] => {
  const rects = rectsOf(parts);
  const placed = [ ...rects ];
  const { grounds, isFloor } = floorsIn(parts, rects);
  const isOnGround = (one: string, its: Rect, other: string, rect: Rect) =>
    (grounds.has(one) && isStandingOn(rect, its)) ||
    (grounds.has(other) && isStandingOn(its, rect));
  const titles = placed.flatMap(([ id, rect ]) => {
    const part = parts.get(id);

    return isFloor(id) &&
      isPlaced(part) &&
      part.text !== '' &&
      kindOf(id) !== 'circle'
      ? [ [ id, titleOf(rect, part) ] as const ]
      : [];
  });

  return [
    ...placed.flatMap(([ id, rect ], index) => [
      ...outOfPlace(parts, rects, id, rect),
      ...placed
        .slice(index + 1)
        .flatMap(([ other, its ]) =>
          isOn(rect, its, 0) && !isOnGround(id, rect, other, its)
            ? crowding(parts, id, other)
            : [],
        ),
      ...titles
        .filter(
          ([ section, title ]) =>
            section !== id &&
            isOn(title, rect, 0) &&
            !isWithin(parts, section, id),
        )
        .map(([ section ]): Fault => fault('over a title', id, section)),
      ...cutWords(parts, id, rect),
    ]),
    ...arrowFaults(parts, routes, rects, titles, isFloor),
  ];
};

/** a fault as a person says it; `called` turns an id into the name the reader knows */
export const sayFault = ({ is, parts }: Fault, called = (id: string) => id) => {
  const [ one = '', other = '' ] = parts.map(called);

  return {
    'behind a part':      `${ one } runs behind ${ other }`,
    'on another arrow':   `${ one } lies on ${ other }`,
    'by their places':    `${ one } and ${ other } lie on each other, by the places their ends were given`,
    'on each other':      `${ one } and ${ other } lie on each other`,
    'on a section':       `${ one } lies on ${ other } and is not in it`,
    'out of its section': `${ one } sticks out of ${ other }`,
    'over a title':       `${ one } covers the title of ${ other }`,
    'too short':          `${ one } is too short to be seen`,
    'with no end':        `${ one } ends on ${ other }, which is not there`,
    'word too long':      `a word of ${ one } is too long: an arrow's words are at most ${ WIDEST_WORDS } px wide, some 25 letters, and go on in the next line only after a space, a slash or a hyphen`,
    'words cut':          `the words of ${ one } are cut`,
    'words on another':   `the words of ${ one } stand on ${ other }`,
  }[ is ];
};

/**
 * It comes of the place a hand or an agent gave an end of the arrow, or of an end that goes nowhere yet. No layout can move that end, so it is named and stops nothing: neither
 * a drawing nor a dig nor a tidy.
 */
export const isByPlace = (parts: Parts, { is, parts: named }: Fault) =>
  OF_WAYS.has(is) &&
  named.some((id) => {
    const arrow = parts.get(id);

    return (
      arrow !== undefined &&
      isArrow(arrow) &&
      (isGiven(arrow) || isStray(arrow))
    );
  });
const isGiven = ({ fromAt, toAt }: Arrow) => Boolean(fromAt ?? toAt);
/** one end goes nowhere yet */
const isStray = ({ from, to }: Arrow) => isLoose(from) || isLoose(to);
const OF_WAYS: ReadonlySet<Fault[ 'is' ]> = new Set([
  'behind a part',
  'by their places',
  'on another arrow',
  'over a title',
  'too short',
  'words on another',
]);

const outOfPlace = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  id: string,
  { h, w, x, y }: Rect,
): Fault[] => {
  const part = parts.get(id);
  const section = isPlaced(part) ? part.in : undefined;
  const around = section === undefined ? undefined : rects.get(section);
  if (!around || section === undefined) return [];
  const isIn =
    x >= around.x &&
    y >= around.y &&
    x + w <= around.x + around.w &&
    y + h <= around.y + around.h;

  return isIn ? [] : [ fault('out of its section', id, section) ];
};

/** two parts on one spot: one in the other is as it should be */
const crowding = (parts: Parts, one: string, other: string): Fault[] => {
  if (isWithin(parts, one, other) || isWithin(parts, other, one)) return [];
  const [ a, b ] = [ one, other ].map((id) => kindOf(id) === 'section');
  if (a === b) return [ fault('on each other', one, other) ];

  return [{ is: 'on a section', parts: a ? [ other, one ] : [ one, other ] }];
};

const cutWords = (parts: Parts, id: string, { h, w }: Rect): Fault[] => {
  const part = parts.get(id);
  if (!isPlaced(part)) return [];

  return isCutAt(kindOf(id), part, [ w, h ]) ? [ fault('words cut', id) ] : [];
};

const arrowFaults = (
  parts: Parts,
  routes: ReadonlyMap<string, Route>,
  rects: ReadonlyMap<string, Rect>,
  titles: readonly Named[],
  isFloor: (id: string) => boolean,
): Fault[] => {
  const solid = [ ...rects ].filter(([ id ]) => !isFloor(id));
  const edges = [ ...rects ]
    .filter(([ id ]) => isFloor(id))
    .flatMap(([ id, rect ]) => edgesOf(rect).map((edge): Named => [ id, edge ]));
  const runs = [ ...routes ].flatMap(([ id, { corners, words }]) => {
    const arrow = parts.get(id);

    return arrow && isArrow(arrow)
      ? [{ arrow, id, pieces: linesIn(corners), words }]
      : [];
  });
  const lost = [ ...parts ].flatMap(([ id, part ]): Fault[] => {
    const end =
      isArrow(part) && [ part.from, part.to ].find((one) => !endRect(rects, one));

    return end ? [ fault('with no end', id, leansOn(end) ?? end) ] : [];
  });
  /** the parts, titles, edges and arrows these words stand on */
  const under = (id: string, words: Rect) => [
    ...[ ...solid, ...titles, ...edges ]
      .filter(([ , rect ]) => isOn(rect, words, 0))
      .map(([ one ]) => one),
    ...runs
      .filter(
        (other) =>
          other.pieces.some((piece) => isOn(piece, words, 0)) ||
          (other.id !== id && other.words && isOn(other.words, words, 0)),
      )
      .map((other) => other.id),
  ];

  return [
    ...lost,
    ...runs.flatMap(({ arrow, id, pieces, words }, index): Fault[] => {
      const [ from, to ] = [ endRect(rects, arrow.from), endRect(rects, arrow.to) ];
      /** he let go right over it */
      const isUnder = (rect: Rect) =>
        (
          [
            [ arrow.from, from ],
            [ arrow.to, to ],
          ] as const
        ).some(([ end, spot ]) => isLoose(end) && spot && isOn(spot, rect, 0));
      const isMet = ([ part, rect ]: Named) =>
        part !== arrow.from &&
        part !== arrow.to &&
        !isUnder(rect) &&
        pieces.some((piece) => isOn(piece, rect, 0));
      // two ends that lie on each other are named already
      const isApart =
        from &&
        to &&
        !isStray(arrow) &&
        (!isOn(from, to, 0) ||
          crowding(parts, arrow.from, arrow.to).length === 0);
      // no way out of a place that the other part covers: it runs through one of the two
      const through =
        from && to && isGiven(arrow) && !isOn(from, to, 0)
          ? [
              [ arrow.from, from, pieces.slice(1) ] as const,
              [ arrow.to, to, pieces.slice(0, -1) ] as const,
            ].filter(([ , rect, others ]) =>
              others.some((piece) => isOn(piece, rect, 0)),
            )
          : [];

      return [
        ...solid
          .filter(isMet)
          .map(([ part ]) => fault('behind a part', id, part)),
        ...through.map(([ part ]) => fault('behind a part', id, part)),
        ...titles
          .filter(
            ([ , title ]) =>
              !isUnder(title) && pieces.some((piece) => isOn(piece, title, 0)),
          )
          .map(([ section ]) => fault('over a title', id, section)),
        ...runs
          .slice(index + 1)
          .filter(
            (other) =>
              !areFork(other.arrow, arrow) &&
              !isOneSide(other.arrow, arrow) &&
              liesOn(pieces, other.pieces),
          )
          .map((other) => fault('on another arrow', id, other.id)),
        // of many by their places each is named once
        ...runs
          .slice(0, index)
          .filter(
            (other) =>
              isOneSide(other.arrow, arrow) && liesOn(pieces, other.pieces),
          )
          .slice(0, 1)
          .map((other) => fault('by their places', other.id, id)),
        ...(isApart && pieces.reduce((sum, { h, w }) => sum + h + w, 0) < SEEN
          ? [ fault('too short', id) ]
          : []),
        ...(words?.isBroken ? [ fault('word too long', id) ] : []),
        ...[ ...new Set(words ? under(id, words) : []) ].map((one) =>
          fault('words on another', id, one),
        ),
      ];
    }),
  ];
};
const liesOn = (one: readonly Rect[], other: readonly Rect[]) =>
  one.some((piece) => other.some((its) => isAlong(piece, its)));
/** a shorter arrow is all head */
const SEEN = 24;

const fault = (is: Fault[ 'is' ], ...parts: string[]): Fault => ({ is, parts });

type Named = readonly [id: string, rect: Rect];
type Parts = ReadonlyMap<string, BlueprintPart>;

export interface Fault {
  is:
    | 'behind a part'
    | 'on a section'
    | 'on another arrow'
    | 'by their places'
    | 'on each other'
    | 'out of its section'
    | 'over a title'
    | 'too short'
    | 'with no end'
    | 'word too long'
    | 'words cut'
    | 'words on another';
  /** the one it is about first */
  parts: string[];
}
