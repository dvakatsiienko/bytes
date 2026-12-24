import type { Part } from '../../wire/index.ts';
import {
  findBySigns,
  HALF,
  hasWords,
  partsIn,
  sharedWords,
  signAddressOf,
  signsOf,
} from '../../wire/index.ts';
import type { Markup, Tag } from './markup.ts';

/**
 * The file, or a block of it, came back without its numbers: written anew by a script or by hand, or saved by
 * a tool that drops them. Which element of the last round is which of these?
 * Only what is sure: a number on the wrong element is worse than a new one.
 * What still has its number is a pair from the start.
 *
 * 1. Markup that stands once in both files, the same to the letter, is the same
 *    element, and so is everything in it. A bare number or a coloured bar is
 *    no such mark: «10» is React's this year and TypeScript's the next.
 * 2. An element that changed goes by the strict rule, unless another one looks
 *    more like it, or two would land on one spot. Something beside it must have
 *    stayed too, or something in it; on both sides when its own words did not.
 * 3. What stands there many times goes with its parent and both its neighbours.
 * 4. Other words in the same place: half of them stayed, and nothing beside either of the two comes as near.
 *
 * Words come first: what is written in an element tells it, and its background or label says nothing for or against. One with
 * no words, a picture, an icon, a tick, is its file: another file is another one, however near the two names are. With the same
 * file or none it goes with its parent and its place there, and other words in its label need it to be the only one of its kind there.
 */
export const pairUp = (
  before: Source,
  now: Source,
  known: readonly (readonly [Tag, Tag])[] = [],
): Map<Tag, Tag> => {
  const old = sidesOf(before);
  const its = sidesOf(now);
  const pairs = new Map<Tag, Tag>();
  /** the same pairs, from the new side */
  const taken = new Map<Tag, Tag>();
  const pair = (from: Tag, to: Tag) => {
    pairs.set(from, to);
    taken.set(to, from);
  };

  const mates = new Map(known);

  for (const [ from, to ] of mates) pair(from, to);

  for (const from of before.tags) {
    const mate = mates.get(from);
    const [ only, ...more ] = its.byWhole.get(old.whole(from)) ?? [];
    const isOnly =
      only !== undefined &&
      more.length === 0 &&
      !pairs.has(from) &&
      !taken.has(only) &&
      !old.isMany(from) &&
      isTelling(from, old.whole(from));
    // one that kept its number and reads the same tells of all in it, however many look like it
    const isKept = mate && its.whole(mate) === old.whole(from);
    const to = isKept ? mate : isOnly ? only : undefined;
    if (!to) continue;
    const inside = its.within(to);
    const both = old
      .within(from)
      .map((tag, index) => [ tag, inside[ index ] ] as const);
    // one in it is known to be another element: then so may this one be
    if (
      both.some(
        ([ tag, other ]) =>
          other &&
          ((pairs.has(tag) && pairs.get(tag) !== other) ||
            (taken.has(other) && taken.get(other) !== tag)),
      )
    )
      continue;

    for (const [ tag, other ] of both) if (other) pair(tag, other);
  }

  // one that stands once in both goes where its file went, whatever stands round it
  const files = [
    Map.groupBy(before.tags, old.fileOf),
    Map.groupBy(now.tags, its.fileOf),
  ] as const;

  /** it may have got a wrapper, or lost one */
  const byFile = new Set<Part>();

  for (const [ file, [ from, ...more ]] of files[ 0 ]) {
    const [ to, ...others ] = files[ 1 ].get(file) ?? [];
    if (file === '' || !from || !to || more.length + others.length > 0)
      continue;
    if (pairs.has(from) || taken.has(to)) continue;
    pair(from, to);
    byFile.add(to.part).add(from.part);
  }

  const bySigns = (from: Tag) => {
    const found = findBySigns(now.body, signAddressOf(from.part));

    return 'element' in found ? its.tagOf.get(found.element) : undefined;
  };
  const said = [ before, now ].map(({ tags }) => Map.groupBy(tags, saidIn)) as [
    Map<string, Tag[]>,
    Map<string, Tag[]>,
  ];
  /** the same words, and nobody else has them */
  const isOneSaid = (from: Tag, to: Tag) => {
    const key = saidIn(from);

    return (
      hasWords(from.part) &&
      key === saidIn(to) &&
      said.every((all) => all.get(key)?.length === 1)
    );
  };
  /** of very many, where each held against each takes seconds: the one that says the same, if there is one alone on both sides */
  const sameSaid = (from: Tag) => {
    const key = saidIn(from);
    const [ to, ...more ] = said[ 1 ].get(key) ?? [];

    return /\p{L}/u.test(key.slice(from.part.tag.length)) &&
      more.length === 0 &&
      said[ 0 ].get(key)?.length === 1
      ? to
      : undefined;
  };
  const isTraded = (from: Part, to: Part) => {
    const [ one, other ] = [ old.tagOf.get(from), its.tagOf.get(to) ];
    if (!one || !other) return false;
    const [ was, is ] = [ old.opening(one), its.opening(other) ];

    return was !== is && (its.openings.has(was) || old.openings.has(is));
  };
  const left = Map.groupBy(
    before.tags.filter((tag) => !pairs.has(tag)),
    ({ part }) => part.tag,
  );
  const byRule = before.tags.flatMap((from): [Tag, Tag][] => {
    if (pairs.has(from) || its.byWhole.has(old.whole(from))) return [];
    const isMany = (left.get(from.part.tag)?.length ?? 0) > MOST_COMPARED;
    const to = isMany ? sameSaid(from) : bySigns(from);

    return to &&
      !taken.has(to) &&
      !old.byWhole.has(its.whole(to)) &&
      (isOneSaid(from, to) || !isTraded(from.part, to.part))
      ? [[ from, to ]]
      : [];
  });
  const claims = Map.groupBy(byRule, ([ , to ]) => to);

  const isPair = (
    from: Part | null | undefined,
    to: Part | null | undefined,
  ) => {
    if (!(from && to)) return !from && !to;
    if (!(from.parent && to.parent)) return !from.parent && !to.parent;
    const tag = old.tagOf.get(from);
    const other = its.tagOf.get(to);
    // a tag with no number of its own, a `br` or one of the template's, is told by its name alone
    if (!(tag && other)) return !tag && !other && from.tag === to.tag;

    return pairs.get(tag) === other;
  };
  const newOf = (part: Part | undefined) => {
    const tag = part && old.tagOf.get(part);

    return tag && pairs.get(tag)?.part;
  };
  const oldOf = (part: Part | undefined) => {
    const tag = part && its.tagOf.get(part);

    return tag && taken.get(tag)?.part;
  };
  /** with no words in either, another file is another one, and so is another label where one of its kind stands beside it or has the label */
  const isAnother = (from: Part, to: Part) => {
    const [ one, other ] = [ old.tagOf.get(from), its.tagOf.get(to) ];
    if (!one || !other) return false;
    if (old.fileOf(one) !== its.fileOf(other)) return true;
    const [ was, is ] = [ from, to ].map(labelsIn) as [string, string];

    return (
      was !== is &&
      !(
        isOnlyThere(from, to) &&
        // the words round it tell it, or the label was nobody else's
        ((from.parent && hasWords(from.parent)) ||
          !(labels[ 1 ].has(was) || labels[ 0 ].has(is)))
      )
    );
  };
  const labels = [ before, now ].map(
    ({ tags }) =>
      new Set(tags.map(({ part }) => labelsIn(part)).filter(Boolean)),
  ) as [Set<string>, Set<string>];
  /** the one of its kind with no words in a parent that is sure */
  const isOnlyThere = (from: Part, to: Part) =>
    isPair(from.parent, to.parent) &&
    old.onlyIn(from.parent, from.tag) === from &&
    its.onlyIn(to.parent, to.tag) === to;
  /** what lies in one of them, or beside it, is known to be with another: two cards may read the same and hold other pictures */
  const isUnder = (part: Part | undefined, outer: Part | null) => {
    if (!part) return true;
    let around = part.parent;
    if (byFile.has(part))
      while (around && around !== outer) around = around.parent;

    return around === outer;
  };
  const isElsewhere = (from: Part, to: Part) =>
    isAnother(from, to) ||
    from.children.some((part) => !isUnder(newOf(part), to)) ||
    to.children.some((part) => !isUnder(oldOf(part), from)) ||
    ([ -1, 1 ] as const).some(
      (step) =>
        !isUnder(newOf(old.beside(from, step)), to.parent) ||
        !isUnder(oldOf(its.beside(to, step)), from.parent),
    );
  const isInPlace = (from: Part, to: Part) => {
    const words = isSameWords(from, to);
    if (isElsewhere(from, to)) return false;
    if (words >= ENOUGH_WORDS || from.children.some(newOf)) return true;
    const sides = ([ -1, 1 ] as const).map(
      (step) => [ old.beside(from, step), its.beside(to, step) ] as const,
    );
    const stayed = sides.filter(([ one, other ]) => isPair(one, other));

    return (
      stayed.length >= (words > 0 ? 1 : 2) &&
      (stayed.some(([ one ]) => one) || isPair(from.parent, to.parent))
    );
  };

  const isBetween = (from: Part, to: Part) =>
    ([ -1, 1 ] as const).every((step) =>
      isPair(old.beside(from, step), its.beside(to, step)),
    );
  /** in the same place of the same row; with nothing written in it that says little, so it has to stand beside the same words too */
  const isInTurn = (from: Part, to: Part) =>
    old.placeOf(from) === its.placeOf(to) &&
    old.rowOf(from) === its.rowOf(to) &&
    (hasWords(from) ||
      ([ -1, 1 ] as const).every((step) => {
        const [ one, other ] = [ old.beside(from, step), its.beside(to, step) ];
        if ([ one, other ].some((part) => part && hasWords(part)))
          return isPair(one, other);
        const [ there, was ] = [ newOf(one), oldOf(other) ];

        return (!there || there === other) && (!was || was === one);
      }));
  /** its words changed where it stands, and no other one there comes as near to it */
  const isReworded = (from: Part, to: Part) => {
    // the place first: to read the words of many rows takes long
    if (!(isInTurn(from, to) || isBetween(from, to)) || isElsewhere(from, to))
      return false;
    const share = sharedOf(from, to);
    const before = from.parent?.children ?? [];
    const there = to.parent?.children ?? [];

    return (
      share >= HALF &&
      before.every((one) => one === from || sharedOf(one, to) < share) &&
      there.every((one) => one === to || sharedOf(from, one) < share)
    );
  };

  /** a tick, a bar or an icon as it was, in its turn; a file or a label tells one that is the only one of its kind there */
  const isSameThere = (from: Part, to: Part) => {
    const { text } = signsOf(from);
    if (
      hasWords(from) ||
      text !== signsOf(to).text ||
      isElsewhere(from, to) ||
      // to the letter as another one is now, or another one was: the two changed places
      isTraded(from, to)
    )
      return false;
    const isShown =
      labelsIn(from) !== '' || old.fileOf(old.tagOf.get(from) as Tag) !== '';

    return (
      (text === '' && isShown && isOnlyThere(from, to)) ||
      isBetween(from, to) ||
      isInTurn(from, to)
    );
  };

  const pairInside = (isIt: (from: Part, to: Part) => boolean) => {
    for (const from of before.tags) {
      const { parent } = from.part;
      const around = parent && old.tagOf.get(parent);
      // the page itself has no number
      const into =
        parent && (around ? pairs.get(around)?.part : bodyOf(parent, now));
      if (pairs.has(from) || !into) continue;
      const [ was, next ] = ([ -1, 1 ] as const).map((step) => {
        const there = old.beside(from.part, step);

        return there ? newOf(there) : null;
      });
      // it can only be in the same place, between the same two, or the one of its kind: to try each of many rows takes long
      const to = [
        into.children[ old.placeOf(from.part) ],
        was === null ? into.children[ 0 ] : was && its.beside(was, 1),
        next === null ? into.children.at(-1) : next && its.beside(next, -1),
        its.onlyIn(into, from.part.tag),
      ]
        .flatMap((part) => (part && its.tagOf.get(part)) ?? [])
        .find(
          (tag) =>
            !taken.has(tag) &&
            tag.part.parent === into &&
            tag.part.tag === from.part.tag &&
            isIt(from.part, tag.part),
        );
      if (to) pair(from, to);
    }
  };

  // one placed may be the neighbour the next one needs
  for (let placed = -1; placed !== pairs.size;) {
    placed = pairs.size;

    for (const [ from, to ] of byRule)
      if (
        claims.get(to)?.length === 1 &&
        !(pairs.has(from) || taken.has(to)) &&
        isInPlace(from.part, to.part)
      )
        pair(from, to);

    for (const from of before.tags) {
      if (pairs.has(from)) continue;
      const [ to, ...more ] = (its.byWhole.get(old.whole(from)) ?? []).filter(
        (tag) =>
          !taken.has(tag) &&
          isPair(from.part.parent, tag.part.parent) &&
          isPair(old.beside(from.part, -1), its.beside(tag.part, -1)) &&
          isPair(old.beside(from.part, 1), its.beside(tag.part, 1)),
      );
      if (to && more.length === 0) pair(from, to);
    }

    pairInside(isReworded);
    // what has words is placed first: it tells where the rest stood
    if (placed === pairs.size) pairInside(isSameThere);
  }

  return pairs;
};

const sidesOf = ({ html, tags }: Source) => {
  const whole = (tag: Tag) => html.slice(tag.start, tag.end);
  const opening = (tag: Tag) => html.slice(tag.start, tag.openEnd);
  const byWhole = Map.groupBy(tags, whole);
  const files = new Map<Tag, string>();
  /** what it shows, where no words tell it: a file or several, or the lines of a drawing */
  const fileOf = (tag: Tag) => {
    const known = files.get(tag);
    if (known !== undefined) return known;
    const { part } = tag;
    // a card's own background is no part of what stands in it
    const isFull = part.children.length > 0 && part.tag !== 'svg';
    const shown = hasWords(part)
      ? ''
      : part.tag === 'svg'
        ? html.slice(tag.openEnd, tag.end)
        : filesIn(isFull ? html.slice(tag.openEnd, tag.end) : opening(tag));
    const file = shown && `${ part.tag } ${ shown }`;
    files.set(tag, file);

    return file;
  };
  const places = new Map<Part, number>();
  const rows = new Map<Part, string>();
  const blank = new Map<Part, Map<string, Part[]>>();
  const placeOf = (part: Part) => {
    if (!places.has(part))
      for (const [ index, one ] of (part.parent?.children ?? []).entries())
        places.set(one, index);

    return places.get(part) ?? 0;
  };

  return {
    beside: (part: Part, step: 1 | -1) =>
      part.parent?.children[ placeOf(part) + step ],
    byWhole,
    fileOf,
    isMany: (tag: Tag) => (byWhole.get(whole(tag))?.length ?? 0) > 1,
    /** the one with this tag and no words in there, if it is alone */
    onlyIn: (parent: Part | null, tag: string) => {
      if (!parent) return undefined;
      const known =
        blank.get(parent) ??
        Map.groupBy(
          parent.children.filter((part) => !hasWords(part)),
          (part) => part.tag,
        );
      blank.set(parent, known);
      const [ only, ...more ] = known.get(tag) ?? [];

      return more.length === 0 ? only : undefined;
    },
    opening,
    openings: new Set(tags.map(opening)),
    placeOf,
    /** the tags it stands among */
    rowOf:    (part: Part) => {
      const { parent } = part;
      if (!parent) return '';
      const known = rows.get(parent);
      const row = known ?? parent.children.map(({ tag }) => tag).join();
      rows.set(parent, row);

      return row;
    },
    tagOf:  new Map(tags.map((tag) => [ tag.part, tag ])),
    whole,
    within: (outer: Tag) =>
      tags.filter(({ end, start }) => start >= outer.start && end <= outer.end),
  };
};

const isSameWords = (one: Part, other: Part) => {
  const [{ label, text }, is ] = [ signsOf(one), signsOf(other) ];
  const isSame = text === is.text && (hasWords(one) || label === is.label);

  return isSame
    ? (`${ label === is.label ? label : '' } ${ text }`.match(/\p{L}+/gu)?.length ??
        0)
    : 0;
};
const ENOUGH_WORDS = 3;
const saidIn = ({ part }: Tag) => {
  const { label, text } = signsOf(part);

  return `${ part.tag }\n${ hasWords(part) ? '' : label }\n${ text }`;
};
const MOST_COMPARED = 200;
/** its own, and those of all it holds */
const labelsIn = (part: Part): string =>
  hasWords(part)
    ? ''
    : [ part, ...partsIn(part) ]
        .map((one) => signsOf(one).label)
        .filter(Boolean)
        .join('\n');
/** in whichever quotes they stand */
const filesIn = (markup: string) =>
  [
    ...markup
      .replaceAll(/&(?:quot|apos|#39|#34);/gu, "'")
      .matchAll(
        /(?:\s(?:src|srcset|data-src|data-srcset|poster|href|data)\s*=|\burl\()\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s>)]+))/giu,
      ),
  ]
    .map((found) => found.slice(1).find(Boolean) ?? '')
    .filter(Boolean)
    .join(' ');
const sharedOf = (one: Part, other: Part) =>
  sharedWords(signsOf(one).text, signsOf(other).text);
/** what lies in the page alone, in no element with a number */
const bodyOf = (parent: Part, { body }: Markup) =>
  parent.parent ? undefined : body;

/** it has words, a picture, or an address of its own */
const isTelling = ({ part }: Tag, whole: string) =>
  /\p{L}/u.test(`${ signsOf(part).label } ${ part.text }`) ||
  /<(?:svg|img)\b|\s(?:id|href|src)=/iu.test(whole);

/** a board's text with no numbers in it, and its tags */
export interface Source extends Markup {
  html: string;
}
