import type { Part } from '../../wire/index.ts';
import {
  findBySigns,
  HALF,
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

  // a picture is its file: one that stands once in both goes where that went, whatever stands round it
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
      (old.opening(from) === its.opening(to) ||
        !(
          its.openings.has(old.opening(from)) ||
          old.openings.has(its.opening(to))
        ))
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
  const isIn = (all: ReadonlyMap<string, Tag[]>, file: string) =>
    file !== '' && all.has(file);
  const labels = [ before, now ].map(
    ({ tags }) => new Set(tags.map(({ part }) => signsOf(part).label)),
  ) as [Set<string>, Set<string>];
  /** its file or its label is another one's there, or this one's was another one's: the two changed places, or nobody can tell */
  const isAnothers = (from: Part, to: Part) => {
    const [ one, other ] = [ old.tagOf.get(from), its.tagOf.get(to) ];
    if (!one || !other) return false;
    const was = { file: old.fileOf(one), label: signsOf(from).label };
    const is = { file: its.fileOf(other), label: signsOf(to).label };

    return (
      (was.file !== is.file &&
        (isIn(files[ 1 ], was.file) || isIn(files[ 0 ], is.file))) ||
      (was.label !== is.label &&
        ((was.label !== '' && labels[ 1 ].has(was.label)) ||
          (is.label !== '' && labels[ 0 ].has(is.label)))) ||
      // another picture: neither its words nor its file's name are what they were
      (was.file !== is.file &&
        (was.label + is.label === '' ||
          sharedWords(was.label, is.label) < HALF) &&
        sharedWords(nameIn(was.file), nameIn(is.file)) < HALF)
    );
  };
  /** what lies in one of them, or beside it, is known to be with another: two cards may read the same and hold other pictures */
  const isUnder = (part: Part | undefined, outer: Part | null) => {
    if (!part) return true;
    let around = part.parent;
    if (byFile.has(part))
      while (around && around !== outer) around = around.parent;

    return around === outer;
  };
  const isElsewhere = (from: Part, to: Part) =>
    isAnothers(from, to) ||
    from.children.some((part) => !isUnder(newOf(part), to)) ||
    to.children.some((part) => !isUnder(oldOf(part), from)) ||
    ([ -1, 1 ] as const).some(
      (step) =>
        !isUnder(newOf(old.beside(from, step)), to.parent) ||
        !isUnder(oldOf(its.beside(to, step)), from.parent),
    );
  const isInPlace = (from: Part, to: Part) => {
    const words = isSameWords(signsOf(from), signsOf(to));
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

  /** its words changed where it stands, and no other one there comes as near to it */
  const isReworded = (from: Part, to: Part) => {
    const isSameRow =
      old.placeOf(from) === its.placeOf(to) &&
      old.rowOf(from) === its.rowOf(to);
    const isBetween = ([ -1, 1 ] as const).every((step) =>
      isPair(old.beside(from, step), its.beside(to, step)),
    );

    // the place first: to read the words of many rows takes long
    if (!(isSameRow || isBetween) || isElsewhere(from, to)) return false;
    const share = sharedOf(from, to);
    const before = from.parent?.children ?? [];
    const there = to.parent?.children ?? [];

    return (
      share >= HALF &&
      before.every((one) => one === from || sharedOf(one, to) < share) &&
      there.every((one) => one === to || sharedOf(from, one) < share)
    );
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

    for (const from of before.tags) {
      const { parent } = from.part;
      const around = parent && old.tagOf.get(parent);
      // the page itself has no number
      const into =
        parent && (around ? pairs.get(around)?.part : bodyOf(parent, now));
      if (pairs.has(from) || !into) continue;
      const to = into.children
        .flatMap((part) => its.tagOf.get(part) ?? [])
        .find(
          (tag) =>
            !taken.has(tag) &&
            tag.part.tag === from.part.tag &&
            isReworded(from.part, tag.part),
        );
      if (to) pair(from, to);
    }
  }

  return pairs;
};

const sidesOf = ({ html, tags }: Source) => {
  const whole = (tag: Tag) => html.slice(tag.start, tag.end);
  const opening = (tag: Tag) => html.slice(tag.start, tag.openEnd);
  const byWhole = Map.groupBy(tags, whole);
  /** the picture it shows */
  const fileOf = (tag: Tag) =>
    /(?:\ssrc\s*=|\burl\()\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s>)]+))/iu
      .exec(opening(tag))
      ?.slice(1)
      .find(Boolean) ?? '';
  const places = new Map<Part, number>();
  const rows = new Map<Part, string>();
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
    isMany:   (tag: Tag) => (byWhole.get(whole(tag))?.length ?? 0) > 1,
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

const isSameWords = (one: Words, other: Words) =>
  one.label === other.label && one.text === other.text
    ? (`${ one.label } ${ one.text }`.match(/\p{L}+/gu)?.length ?? 0)
    : 0;
const ENOUGH_WORDS = 3;
const saidIn = ({ part }: Tag) => {
  const { label, text } = signsOf(part);

  return `${ part.tag }\n${ label }\n${ text }`;
};
const MOST_COMPARED = 200;
/** a file's own name, with no folder and no ending */
const nameIn = (file: string) =>
  file
    .replace(/[#?].*$/u, '')
    .replace(/^.*\//u, '')
    .replace(/\.\w+$/u, '');
const sharedOf = (one: Part, other: Part) =>
  sharedWords(signsOf(one).text, signsOf(other).text);
/** what lies in the page alone, in no element with a number */
const bodyOf = (parent: Part, { body }: Markup) =>
  parent.parent ? undefined : body;

type Words = Pick<ReturnType<typeof signsOf>, 'label' | 'text'>;

/** it has words, a picture, or an address of its own */
const isTelling = ({ part }: Tag, whole: string) =>
  /\p{L}/u.test(`${ signsOf(part).label } ${ part.text }`) ||
  /<(?:svg|img)\b|\s(?:id|href|src)=/iu.test(whole);

/** a board's text with no numbers in it, and its tags */
export interface Source extends Markup {
  html: string;
}
