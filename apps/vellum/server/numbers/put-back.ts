import type { Part } from '../../wire/index.ts';
import {
  HALF,
  hasWords,
  partsIn,
  sharedWords,
  signsOf,
  spokenOf,
} from '../../wire/index.ts';
import type { Markup, Tag } from './markup.ts';

/**
 * The file, or a block of it, came back without its numbers: written anew by a script or by hand, or saved by
 * a tool that drops them. Which element of the last round is which of these?
 * Only what is sure: a number on the wrong element is worse than a new one, and a comment that lost its place says so.
 * What still has its number is a pair from the start.
 *
 * Words tell an element, and nothing wordless in it or beside it speaks for or against them:
 * 1. Markup of three words or more that stands once in both files, the same to the letter, and so everything in it.
 * 2. The same markup or words, once in both files: three of them, or fewer with something known around, beside or in it.
 * 3. Its place, between the same two or in its turn, where half of its words stayed and nothing there comes as near.
 * 4. A box with no words of its own: half of what is written in it is in one box again.
 *
 * One with no words, a picture, an icon, a tick, a «10», is told by its markup alone, to the letter, once in a parent
 * that is known, beside the same words. Restyled or with another file it may be another one, and nobody can tell.
 */
export const pairUp = (
  before: Source,
  now: Source,
  known: readonly (readonly [Tag, Tag])[] = [],
): Map<Tag, Tag> => {
  const old = sidesOf(before);
  const its = sidesOf(now);
  const pairs = new Map(known);
  /** the same pairs, from the new side */
  const taken = new Map(known.map(([ from, to ]) => [ to, from ]));
  const mates = new Map(known);
  const pair = (from: Tag, to: Tag) => {
    pairs.set(from, to);
    taken.set(to, from);
  };

  for (const from of before.tags) {
    const mate = mates.get(from);
    const only = hasEnoughWords(from.part)
      ? onlyOne(old.byWhole, its.byWhole, old.whole(from))
      : undefined;
    // one that kept its number and reads the same tells of all in it, however many look like it
    const isKept = mate && its.whole(mate) === old.whole(from);
    const to = isKept ? mate : only;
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

  const isPair = (from: Part | undefined, to: Part | undefined) => {
    if (!(from && to)) return !from && !to;
    // the page itself
    if (!(from.parent && to.parent)) return !from.parent && !to.parent;
    const tag = old.tagOf.get(from);
    const other = its.tagOf.get(to);

    // a tag that gets no number is told by what it says
    return tag && other
      ? pairs.get(tag) === other
      : !tag && !other && saidBy(from) === saidBy(to);
  };
  const isAround = (from: Part, to: Part) =>
    isPair(from.parent ?? undefined, to.parent ?? undefined);
  const isBeside = (from: Part, to: Part, step: -1 | 1) =>
    isPair(old.beside(from, step), its.beside(to, step));
  const isBetween = (from: Part, to: Part) =>
    isBeside(from, to, -1) && isBeside(from, to, 1);

  const bySaid = (from: Part, isFar = false) => {
    const tag = old.tagOf.get(from);
    const to =
      (tag && onlyOne(old.byWhole, its.byWhole, old.whole(tag))) ??
      onlyOne(old.bySaid, its.bySaid, saidBy(from));
    // its words went somewhere else, and what stands in its place has half of them, as nothing had before
    if (
      !to ||
      inPlaceOf(from).some(
        (there) =>
          there !== to &&
          !taken.has(there) &&
          !old.bySaid.has(saidBy(there.part)) &&
          sharedOf(from, there.part) >= HALF,
      )
    )
      return undefined;
    const around = to.part.parent && its.tagOf.get(to.part.parent);
    const isKnownBy =
      isAround(from, to.part) ||
      ([ -1, 1 ] as const).some(
        (step) => old.beside(from, step) && isBeside(from, to.part, step),
      ) ||
      wordedIn(from).some((part) => {
        const tag = old.tagOf.get(part);

        return tag && pairs.get(tag)?.part.parent === to.part;
      }) ||
      // far from where it stood, but not in a box that is known to be another one
      (isFar && !(around && taken.has(around)) && hasEnoughWords(from));

    return isKnownBy ? to : undefined;
  };

  /** what may stand where it stood: in its turn, or beside the same one */
  const inPlaceOf = (from: Part) => {
    const into = newOf(from.parent);
    if (!into) return [];
    const [ was, next ] = ([ -1, 1 ] as const).map((step) => {
      const there = old.beside(from, step);

      return there ? newOf(there) : null;
    });
    const row = wordedIn(into);

    // to try each of many rows takes long
    return [
      row[ old.placeOf(from) ],
      was === null ? row[ 0 ] : was && its.beside(was, 1),
      next === null ? row.at(-1) : next && its.beside(next, -1),
    ]
      .filter((part) => part?.parent === into && part.tag === from.tag)
      .flatMap((part) => (part && its.tagOf.get(part)) ?? []);
  };
  /** its words may have changed where it stands */
  const byPlace = (from: Part) =>
    inPlaceOf(from).find(({ part }) => isStillIt(from, part));
  /** one that is known already is no rival */
  const isPlacedOld = (part: Part) => {
    const tag = old.tagOf.get(part);

    return tag !== undefined && pairs.has(tag);
  };
  const isPlacedNow = (part: Part) => {
    const tag = its.tagOf.get(part);

    return tag !== undefined && taken.has(tag);
  };
  const isStillIt = (from: Part, to: Part) => {
    const share = sharedOf(from, to);
    if (share < HALF) return false;
    const isHeld = isBetween(from, to);
    if (isHeld && saidBy(from) === saidBy(to)) return true;

    return (
      (isHeld ||
        (old.placeOf(from) === its.placeOf(to) &&
          old.rowOf(from) === its.rowOf(to))) &&
      wordedIn(from.parent).every(
        (one) => one === from || isPlacedOld(one) || sharedOf(one, to) < share,
      ) &&
      wordedIn(to.parent).every(
        (one) => one === to || isPlacedNow(one) || sharedOf(from, one) < share,
      )
    );
  };
  const newOf = (part: Part | null) => {
    if (!part?.parent) return now.body;
    const tag = old.tagOf.get(part);

    return tag && pairs.get(tag)?.part;
  };

  const byWhatIsIn = (from: Part) => {
    const parts = wordedIn(from);
    if (hasOwnWords(from)) return undefined;
    const known = parts.flatMap((part) => newOf(part) ?? []);
    // in a part that is known, words that stand once in both files are enough
    const found =
      known.length > 0
        ? known
        : parts.flatMap(
            (part) => onlyOne(old.bySaid, its.bySaid, saidBy(part))?.part ?? [],
          );
    const box = found[ 0 ]?.parent;
    const isOne =
      box?.tag === from.tag &&
      (known.length > 0 || isAround(from, box)) &&
      found.length >= parts.length * HALF &&
      found.every(({ parent }) => parent === box) &&
      wordedIn(box).every((part) => {
        const tag = its.tagOf.get(part);
        const was = tag && taken.get(tag);

        return !was || was.part.parent === from;
      });

    return isOne ? its.tagOf.get(box) : undefined;
  };

  const place = (find: (from: Part) => Tag | undefined) => {
    for (const from of before.tags) {
      if (pairs.has(from) || !hasWords(from.part)) continue;
      const to = find(from.part);
      if (to && !taken.has(to)) pair(from, to);
    }
  };

  // one placed may be the neighbour the next one needs
  for (let placed = -1; placed !== pairs.size;) {
    placed = pairs.size;
    place((from) => bySaid(from));
    place(byPlace);
    if (placed === pairs.size) place(byWhatIsIn);
    if (placed === pairs.size) place((from) => bySaid(from, true));
  }

  // the one it lies in comes before it, so once through is enough
  for (const from of before.tags) {
    const into = newOf(from.part.parent);
    if (pairs.has(from) || hasWords(from.part) || !into) continue;
    const onlyThere = (by: 'opening' | 'whole') =>
      onlyOne(
        old.wordlessIn(from.part.parent, by),
        its.wordlessIn(into, by),
        old[ by ](from),
      );
    const opened = onlyThere('opening');
    // a «10» says how many and never which one: it goes by its tag
    const same = from.part.text.trim() === '' ? onlyThere('whole') : undefined;
    const to =
      same ??
      (opened && isInside(wholesIn(old, from), wholesIn(its, opened))
        ? opened
        : undefined);
    if (to && !taken.has(to) && isBetween(from.part, to.part)) pair(from, to);
  }

  return pairs;
};

const sidesOf = ({ html, tags }: Source) => {
  const whole = (tag: Tag) => html.slice(tag.start, tag.end);
  const opening = (tag: Tag) => html.slice(tag.start, tag.openEnd);
  const tagOf = new Map(tags.map((tag) => [ tag.part, tag ]));
  const places = new Map<Part, number>();
  const rows = new Map<Part | null, string>();
  const wordless = new Map<Part | null, Record<By, Map<string, Tag[]>>>();
  /** its place among those with words, or the place of the next one with words */
  const placeOf = (part: Part) => {
    if (!places.has(part)) {
      let place = 0;

      for (const one of part.parent?.children ?? []) {
        places.set(one, place);
        if (hasWords(one)) place += 1;
      }
    }

    return places.get(part) ?? 0;
  };

  return {
    /** the nearest one with words on that side */
    beside: (part: Part, step: -1 | 1) =>
      wordedIn(part.parent)[
        placeOf(part) + (step === 1 && !hasWords(part) ? 0 : step)
      ],
    bySaid:  Map.groupBy(tags, ({ part }) => saidBy(part)),
    byWhole: Map.groupBy(tags, whole),
    opening,
    placeOf,
    /** the tags with words it stands among */
    rowOf:   ({ parent }: Part) => {
      const row =
        rows.get(parent) ??
        wordedIn(parent)
          .map(({ tag }) => tag)
          .join();
      rows.set(parent, row);

      return row;
    },
    tagOf,
    whole,
    within: (outer: Tag) =>
      tags.filter(({ end, start }) => start >= outer.start && end <= outer.end),
    wordlessIn: (parent: Part | null, by: By) => {
      const there = (parent?.children ?? []).flatMap(
        (part) => (hasWords(part) ? undefined : tagOf.get(part)) ?? [],
      );
      const known = wordless.get(parent) ?? {
        opening: Map.groupBy(there, opening),
        whole:   Map.groupBy(there, whole),
      };
      wordless.set(parent, known);

      return known[ by ];
    },
  };
};
type By = 'opening' | 'whole';

/** the one with this key, when it stands once on both sides */
const onlyOne = (
  before: ReadonlyMap<string, readonly Tag[]>,
  now: ReadonlyMap<string, readonly Tag[]>,
  key: string,
) => {
  const there = now.get(key) ?? [];

  return before.get(key)?.length === 1 && there.length === 1
    ? there[ 0 ]
    : undefined;
};

/** a line of a drawing has no tag of its own: a drawing is told by its whole markup alone */
const wholesIn = (side: ReturnType<typeof sidesOf>, { part }: Tag) =>
  part.children.map((child) => {
    const tag = side.tagOf.get(child);

    return tag ? side.whole(tag) : '';
  });
/** a picture's new drawing is another picture; a box is still the same with more than half of it there, to the letter */
const isInside = (was: readonly string[], is: readonly string[]) =>
  was.length + is.length === 0 ||
  was.filter((one) => one !== '' && is.includes(one)).length >
    Math.max(was.length, is.length) * HALF;

/** read once for each: a tree never changes */
const wordedIn = (parent: Part | null): readonly Part[] => {
  if (!parent) return [];
  const known = worded.get(parent) ?? parent.children.filter(hasWords);
  worded.set(parent, known);

  return known;
};
const worded = new WeakMap<Part, readonly Part[]>();
/** words that stand in it and in nothing it holds */
const hasOwnWords = (part: Part) => {
  let text = part.text;

  for (const child of part.children) text = text.replace(child.text, () => ' ');

  return hasWords({ text });
};
/** its words, and the tags they stand in: a button that says «Buy» is no line that says it */
const saidBy = (part: Part) => {
  const known = said.get(part);
  if (known !== undefined) return known;
  const tags = [ part, ...partsIn(part).filter(hasWords) ].map(({ tag }) => tag);
  const key = `${ tags.join() }\n${ signsOf(part).text }`;
  said.set(part, key);

  return key;
};
const said = new WeakMap<Part, string>();
const sharedOf = (one: Part, other: Part) =>
  sharedWords(spokenOf(one), spokenOf(other));
/** so many that nothing else says the same by chance */
const hasEnoughWords = ({ text }: Part) =>
  (text.match(/\p{L}+/gu)?.length ?? 0) >= 3;

/** a board's text with no numbers in it, and its tags */
export interface Source extends Markup {
  html: string;
}
