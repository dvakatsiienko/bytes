import type { Part } from '../../wire/index.ts';
import { findBySigns, signAddressOf, signsOf } from '../../wire/index.ts';

/**
 * The file came back without its numbers: written anew by a script, or saved by
 * a tool that drops them. Which element of the last round is which of these?
 * Only what is sure: a number on the wrong element is worse than a new one.
 *
 * First the two files are lined up, an equal stretch at a time, and an element
 * with no words goes only where its parent went. Then the strict rule places
 * what is left, unless two would land on one spot.
 */
export const pairUp = (
  before: readonly Part[],
  now: readonly Part[],
  body: Part,
): Map<Part, Part> => {
  const known = new Set(now);
  const byRule = new Map<Part, Part>();

  for (const part of before) {
    const found = findBySigns(body, signAddressOf(part));
    if ('element' in found && known.has(found.element))
      byRule.set(part, found.element);
  }
  const claims = Map.groupBy(byRule.values(), (part) => part);
  const pairs = new Map<Part, Part>();

  for (const [ from, to ] of equalStretches(before, now)) {
    const other = byRule.get(from);
    if (other && other !== to) continue;
    const isSameParent =
      from.parent !== null &&
      to.parent !== null &&
      (from.parent.parent === null && to.parent.parent === null
        ? true
        : pairs.get(from.parent) === to.parent);
    if (LETTER.test(wordsOf(from)) || isSameParent) pairs.set(from, to);
  }
  const taken = new Set(pairs.values());

  for (const [ from, to ] of byRule)
    if (!pairs.has(from) && !taken.has(to) && claims.get(to)?.length === 1)
      pairs.set(from, to);

  return pairs;
};

/** the pairs of the longest equal stretch, then of what stands before it and after it, and so on; in order */
const equalStretches = (
  before: readonly Part[],
  now: readonly Part[],
): [Part, Part][] => {
  const old = before.map(shapeOf);
  const shapes = now.map(shapeOf);
  const places = Map.groupBy(shapes.keys(), (index) => shapes[ index ] ?? '');
  const pairs: [number, number][] = [];
  const todo: [number, number, number, number][] = [
    [ 0, before.length, 0, now.length ],
  ];

  for (let range = todo.pop(); range; range = todo.pop()) {
    const [ oldFrom, oldTo, nowFrom, nowTo ] = range;
    let best = { length: 0, now: nowFrom, old: oldFrom };
    let lengths = new Map<number, number>();

    for (let i = oldFrom; i < oldTo; i += 1) {
      const next = new Map<number, number>();

      for (const j of places.get(old[ i ] ?? '') ?? []) {
        if (j < nowFrom || j >= nowTo) continue;
        const length = (lengths.get(j - 1) ?? 0) + 1;
        next.set(j, length);
        if (length > best.length)
          best = { length, now: j - length + 1, old: i - length + 1 };
      }
      lengths = next;
    }
    if (best.length === 0) continue;

    for (let i = 0; i < best.length; i += 1)
      pairs.push([ best.old + i, best.now + i ]);

    todo.push(
      [ oldFrom, best.old, nowFrom, best.now ],
      [ best.old + best.length, oldTo, best.now + best.length, nowTo ],
    );
  }

  return pairs
    .toSorted(([ a ], [ b ]) => a - b)
    .flatMap(([ from, to ]): [Part, Part][] => {
      const one = before[ from ];
      const other = now[ to ];

      return one && other ? [[ one, other ]] : [];
    });
};

const wordsOf = (part: Part) => {
  const { label, text } = signsOf(part);

  return `${ label } ${ text }`;
};
const shapeOf = (part: Part) => `${ part.tag }|${ wordsOf(part) }`;
const LETTER = /\p{L}/u;
