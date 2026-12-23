import { readOrder, spotOf } from '../../layout/index.ts';
import { isPlaced, kindOf } from '../../wire/index.ts';
import type { Canvas } from './canvas-file.ts';

/** what a drawing is, in one line for the list: its title, the text that stands over all of it, or else what it shows, in the order it is read */
export const lineOf = (canvas: Canvas): string => {
  const outer = [ ...canvas ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === undefined ? { id, part } : [],
  );
  const [ top ] = outer.toSorted(
    ({ part: a }, { part: b }) => a.at[ 1 ] - b.at[ 1 ] || a.at[ 0 ] - b.at[ 0 ],
  );
  if (!top) return 'nothing drawn yet';
  if (kindOf(top.id) === 'text' && top.part.text.trim())
    return short(top.part.text);
  const names = new Map(
    outer.map(({ id, part }) => [
      id,
      part.text || ('board' in part ? part.board : ''),
    ]),
  );
  const { rows } = readOrder(outer.map(({ id, part }) => spotOf([ id, part ])));

  return short(
    rows
      .flat()
      // a card's first line is its name
      .flatMap((id) => names.get(id)?.trim().split('\n', 1) ?? [])
      .filter(Boolean)
      .join(', '),
  );
};

/** the words of a file somebody else wrote stand in it, so no control character goes on */
const short = (words: string) => {
  const line = words.replaceAll(/[\s\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();

  return line.length > MOST ? `${ line.slice(0, MOST).trimEnd() }…` : line;
};
const MOST = 120;
