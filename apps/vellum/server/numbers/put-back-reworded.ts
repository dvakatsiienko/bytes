import type { Part } from '../../wire/index.ts';
import { spokenOf } from '../../wire/index.ts';
import type { Markup, Tag } from './markup.ts';

/**
 * What `put-back.ts` leaves: an element that stands where it stood with other words. It only adds to that rule and tells it nothing.
 *
 * Its parent is known, by that rule or by this one, so from the outside in and never by a child; the row in it has the same tags
 * as before; at least half of its words stand, as many as came, and no other one of the row that nobody placed shares as many with it, then or now.
 * A row that was deleted for another one with half the same words is taken for it: a comment there says what it said then.
 */
export const withReworded = (
  last: Markup,
  now: Markup,
  /** the numbers that rule gave back or found in place */
  placed: ReadonlyMap<Tag, string>,
): ReadonlyMap<Tag, string> => {
  const numbers = new Set(placed.values());
  const byNumber = new Map(
    last.tags.map((tag) => [ tag.number?.value, tag.part ]),
  );
  /** each known one of the last round, and which it is now */
  const known = new Map<Part, Part>([[ last.body, now.body ]]);

  for (const [{ part }, number ] of placed) {
    const was = byNumber.get(number);
    if (was) known.set(was, part);
  }
  const taken = new Set([ ...placed.keys() ].map(({ part }) => part));
  const its = new Map(now.tags.map((tag) => [ tag.part, tag ]));
  const old = new Map(last.tags.map((tag) => [ tag.part, tag ]));
  const wanted = new Map(placed);

  // in the file's order a parent comes before what is in it
  for (const row of [ last.body, ...last.tags.map(({ part }) => part) ]) {
    const other = known.get(row);
    if (!other || !isSameRow(row, other)) continue;
    const isFree = (part: Part) => {
      const number = old.get(part)?.number?.value;

      return number !== undefined && !numbers.has(number);
    };
    const free = row.children.map((part) =>
      isFree(part) ? wordsOf(part) : [],
    );
    const there = other.children.map((part) =>
      its.has(part) && !taken.has(part) ? wordsOf(part) : [],
    );

    for (const index of rewordedIn(free, there)) {
      const [ from, to ] = [ row.children[ index ], other.children[ index ] ];
      const tag = to && its.get(to);
      const number = from && old.get(from)?.number?.value;
      if (!from || !to || !tag || number === undefined) continue;
      if (!isSaidAnew(from, to)) continue;
      known.set(from, to);
      wanted.set(tag, number);
    }
  }

  return wanted;
};

const isSameRow = (one: Part, other: Part) =>
  one.children.length === other.children.length &&
  one.children.every(({ tag }, index) => tag === other.children[ index ]?.tag);

/** the turns at which at least half of the words stand, and more of them than at any other */
const rewordedIn = (
  before: readonly (readonly string[])[],
  now: readonly (readonly string[])[],
) => {
  const counts = before.map(countOf);
  /** where each word stands now, and how often */
  const places = new Map<string, [index: number, times: number][]>();

  for (const [ index, words ] of now.entries())
    for (const [ word, times ] of countOf(words))
      places.set(word, [ ...(places.get(word) ?? []), [ index, times ]]);
  const own = before.map(() => 0);
  /** the most any other one of the row shares with it, on either side */
  const rivals = before.map(() => 0);

  for (const [ index, words ] of counts.entries()) {
    const shared = new Map<number, number>();

    for (const [ word, times ] of words)
      for (const [ at, there ] of places.get(word) ?? [])
        shared.set(at, (shared.get(at) ?? 0) + Math.min(times, there));

    for (const [ at, many ] of shared)
      if (at === index) own[ index ] = many;
      else
        for (const one of [ index, at ])
          rivals[ one ] = Math.max(rivals[ one ] ?? 0, many);
  }

  return own.flatMap((many, index) => {
    const all = (before[ index ]?.length ?? 0) + (now[ index ]?.length ?? 0);

    return many > (rivals[ index ] ?? 0) &&
      4 * many >= all &&
      2 * many >= (before[ index ]?.length ?? 0)
      ? [ index ]
      : [];
  });
};

/** other words than then, and none that a template draws later: a comment on it can say both */
const isSaidAnew = (from: Part, to: Part) =>
  from.text !== to.text &&
  spokenOf(from) !== spokenOf(to) &&
  !`${ from.text }${ to.text }`.includes('{{');

const countOf = (words: readonly string[]) => {
  const count = new Map<string, number>();

  for (const word of words) count.set(word, (count.get(word) ?? 0) + 1);

  return count;
};
const wordsOf = (part: Part): readonly string[] =>
  spokenOf(part)
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
