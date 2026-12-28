import { readOrder, spotOf } from '../../layout/index.ts';
import { isPlaced, kindOf, oneLine } from '../../wire/index.ts';
import type { Blueprint } from '../../wire/index.ts';

/** what a drawing is, in one line for the list: its title, the text that stands over all of it, or else what it shows, in the order it is read */
export const lineOf = (blueprint: Blueprint): string => {
  const outer = [ ...blueprint ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === undefined ? { id, part } : [],
  );
  const [ top ] = outer.toSorted(
    ({ part: a }, { part: b }) => a.at[ 1 ] - b.at[ 1 ] || a.at[ 0 ] - b.at[ 0 ],
  );
  if (!top) return 'nothing drawn yet';
  const end = top.part.at[ 1 ] + top.part.size[ 1 ];
  const isTitle =
    kindOf(top.id) === 'text' &&
    top.part.text.trim() !== '' &&
    outer.every(({ id, part }) => id === top.id || part.at[ 1 ] >= end);
  if (isTitle) return oneLine(top.part.text, MOST);
  const names = new Map(
    outer.map(({ id, part }) => [
      id,
      part.text || ('screen' in part ? part.screen : ''),
    ]),
  );
  const { rows } = readOrder(outer.map(({ id, part }) => spotOf([ id, part ])));

  return oneLine(
    rows
      .flat()
      // a card's first line is its name
      .flatMap((id) => names.get(id)?.trim().split('\n', 1) ?? [])
      .filter(Boolean)
      .join(', '),
    MOST,
  );
};

const MOST = 120;
