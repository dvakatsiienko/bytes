import type { Part } from '../../wire/index.ts';
import { findBySigns, signAddressOf, signsOf } from '../../wire/index.ts';
import type { Markup, Tag } from './markup.ts';

/**
 * The file came back without its numbers: written anew by a script, or saved by
 * a tool that drops them. Which element of the last round is which of these?
 * Only what is sure: a number on the wrong element is worse than a new one.
 *
 * 1. Markup that stands once in both files, the same to the letter, is the same
 *    element, and so is everything in it. A bare number or a coloured bar is
 *    no such mark: «10» is React's this year and TypeScript's the next.
 * 2. An element that changed goes by the strict rule, unless another one looks
 *    more like it, or two would land on one spot. Something beside it must have
 *    stayed too, or something in it; on both sides when its own words did not.
 * 3. What stands there many times goes with its parent and both its neighbours.
 */
export const pairUp = (before: Source, now: Source): Map<Tag, Tag> => {
  const old = sidesOf(before);
  const its = sidesOf(now);
  const pairs = new Map<Tag, Tag>();
  /** the same pairs, from the new side */
  const taken = new Map<Tag, Tag>();
  const pair = (from: Tag, to: Tag) => {
    pairs.set(from, to);
    taken.set(to, from);
  };

  for (const from of before.tags) {
    if (pairs.has(from) || !isTelling(from, old.whole(from))) continue;
    const [ to, ...more ] = its.byWhole.get(old.whole(from)) ?? [];
    if (!to || taken.has(to) || more.length > 0 || old.isMany(from)) continue;
    const inside = its.within(to);

    for (const [ index, tag ] of old.within(from).entries()) {
      const other = inside[ index ];
      if (other) pair(tag, other);
    }
  }

  const byRule = before.tags.flatMap((from): [Tag, Tag][] => {
    if (pairs.has(from) || its.byWhole.has(old.whole(from))) return [];
    const found = findBySigns(now.body, signAddressOf(from.part));
    const to = 'element' in found ? its.tagOf.get(found.element) : undefined;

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
  /** what lies in one of them, or beside it, is known to be with another: two cards may read the same and hold other pictures */
  const isElsewhere = (from: Part, to: Part) =>
    from.children.some((part) => (newOf(part)?.parent ?? to) !== to) ||
    to.children.some((part) => (oldOf(part)?.parent ?? from) !== from) ||
    ([ -1, 1 ] as const).some(
      (step) =>
        (newOf(old.beside(from, step))?.parent ?? to.parent) !== to.parent ||
        (oldOf(its.beside(to, step))?.parent ?? from.parent) !== from.parent,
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
  }

  return pairs;
};

const sidesOf = ({ html, tags }: Source) => {
  const whole = (tag: Tag) => html.slice(tag.start, tag.end);
  const opening = (tag: Tag) => html.slice(tag.start, tag.openEnd);
  const byWhole = Map.groupBy(tags, whole);
  const places = new Map<Part, number>();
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
    isMany:   (tag: Tag) => (byWhole.get(whole(tag))?.length ?? 0) > 1,
    opening,
    openings: new Set(tags.map(opening)),
    tagOf:    new Map(tags.map((tag) => [ tag.part, tag ])),
    whole,
    within:   (outer: Tag) =>
      tags.filter(({ end, start }) => start >= outer.start && end <= outer.end),
  };
};

const isSameWords = (one: Words, other: Words) =>
  one.label === other.label && one.text === other.text
    ? (`${ one.label } ${ one.text }`.match(/\p{L}+/gu)?.length ?? 0)
    : 0;
const ENOUGH_WORDS = 3;
type Words = Pick<ReturnType<typeof signsOf>, 'label' | 'text'>;

/** it has words, a picture, or an address of its own */
const isTelling = ({ part }: Tag, whole: string) =>
  /\p{L}/u.test(`${ signsOf(part).label } ${ part.text }`) ||
  /<(?:svg|img)\b|\s(?:id|href|src)=/iu.test(whole);

/** a screen's text with no numbers in it, and its tags */
export interface Source extends Markup {
  html: string;
}
