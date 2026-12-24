import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';
import { rectsOf } from './arrows.ts';
import type { Rect } from './arrows.ts';
import { floorsIn, isStandingOn } from './grounds.ts';
import { isCutAt, SIGN } from './part-size.ts';
import {
  areFork,
  edgesOf,
  isAlong,
  isOn,
  linesIn,
  routesOf,
  titleOf,
} from './routes.ts';
import type { Route } from './routes.ts';
import { widthOf } from './words-width.ts';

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
      ? [ [ id, titleOf(rect, part.text) ] as const ]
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
            !isInside(parts, section, id) &&
            isOn(title, rect, 0),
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
    'on each other':      `${ one } and ${ other } lie on each other`,
    'on a section':       `${ one } lies on ${ other } and is not in it`,
    'out of its section': `${ one } sticks out of ${ other }`,
    'over a title':       `${ one } covers the title of ${ other }`,
    'too short':          `${ one } is too short to be seen`,
    'with no end':        `${ one } ends on ${ other }, which is not there`,
    'words cut':          `the words of ${ one } are cut`,
    'words on another':   `the words of ${ one } stand on ${ other }`,
  }[ is ];
};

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
  if (isInside(parts, one, other) || isInside(parts, other, one)) return [];
  const [ a, b ] = [ one, other ].map((id) => kindOf(id) === 'section');
  if (a === b) return [ fault('on each other', one, other) ];

  return [{ is: 'on a section', parts: a ? [ other, one ] : [ one, other ] }];
};

const cutWords = (parts: Parts, id: string, { h, w }: Rect): Fault[] => {
  const part = parts.get(id);
  if (!isPlaced(part)) return [];
  const isCut =
    kindOf(id) === 'section'
      ? part.text.includes('\n') ||
        widthOf(part.text, 'title') >
          w - 2 * Math.min(16, w / 5) - (isLevel(part) ? SIGN : 0)
      : isCutAt(kindOf(id), part, [ w, h ]);

  return isCut ? [ fault('words cut', id) ] : [];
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
      isArrow(part) && [ part.from, part.to ].find((one) => !rects.has(one));

    return end ? [ fault('with no end', id, end) ] : [];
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
      const isMet = ([ part, rect ]: Named) =>
        part !== arrow.from &&
        part !== arrow.to &&
        pieces.some((piece) => isOn(piece, rect, 0));
      const [ from, to ] = [ rects.get(arrow.from), rects.get(arrow.to) ];
      // two ends that lie on each other are named already
      const isApart =
        from &&
        to &&
        (!isOn(from, to, 0) ||
          crowding(parts, arrow.from, arrow.to).length === 0);

      return [
        ...solid
          .filter(isMet)
          .map(([ part ]) => fault('behind a part', id, part)),
        ...titles
          .filter(([ , title ]) => pieces.some((piece) => isOn(piece, title, 0)))
          .map(([ section ]) => fault('over a title', id, section)),
        ...runs
          .slice(index + 1)
          .filter(
            (other) =>
              !areFork(other.arrow, arrow) &&
              pieces.some((piece) =>
                other.pieces.some((one) => isAlong(piece, one)),
              ),
          )
          .map((other) => fault('on another arrow', id, other.id)),
        ...(isApart && pieces.reduce((sum, { h, w }) => sum + h + w, 0) < SEEN
          ? [ fault('too short', id) ]
          : []),
        ...(words?.isBroken ? [ fault('words cut', id) ] : []),
        ...[ ...new Set(words ? under(id, words) : []) ].map((one) =>
          fault('words on another', id, one),
        ),
      ];
    }),
  ];
};
/** a shorter arrow is all head */
const SEEN = 24;

/** the part sits in the section, at any depth */
const isInside = (parts: Parts, id: string, section: string) => {
  let part = parts.get(id);

  while (isPlaced(part) && part.in !== undefined) {
    if (part.in === section) return true;
    part = parts.get(part.in);
  }

  return false;
};

const fault = (is: Fault[ 'is' ], ...parts: string[]): Fault => ({ is, parts });

type Named = readonly [id: string, rect: Rect];
type Parts = ReadonlyMap<string, CanvasPart>;

export interface Fault {
  is:
    | 'behind a part'
    | 'on a section'
    | 'on another arrow'
    | 'on each other'
    | 'out of its section'
    | 'over a title'
    | 'too short'
    | 'with no end'
    | 'words cut'
    | 'words on another';
  /** the one it is about first */
  parts: string[];
}
