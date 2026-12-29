import { isPlaced, kindOf, oneLine } from '../../wire/index.ts';
import type { Blueprint } from '../../wire/index.ts';

/** a drawing's title, in one line for the list: the text that stands over all of it */
export const titleIn = (blueprint: Blueprint): string | undefined => {
  const outer = [ ...blueprint ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === undefined ? { id, part } : [],
  );
  const [ top ] = outer.toSorted(
    ({ part: a }, { part: b }) => a.at[ 1 ] - b.at[ 1 ] || a.at[ 0 ] - b.at[ 0 ],
  );
  if (!top) return undefined;
  const end = top.part.at[ 1 ] + top.part.size[ 1 ];
  const isTitle =
    kindOf(top.id) === 'text' &&
    top.part.text.trim() !== '' &&
    outer.every(({ id, part }) => id === top.id || part.at[ 1 ] >= end);

  return isTitle ? oneLine(top.part.text, MOST) : undefined;
};

const MOST = 120;
