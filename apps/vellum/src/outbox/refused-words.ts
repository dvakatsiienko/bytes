import type { Arrow, EndPlace } from '../../wire/index.ts';
import type { Press } from '@/outbox/outbox.ts';
import { stepKeysOf } from '@/outbox/steps-behind.ts';

/** an edit the server refused that has words of his in it: they go back to him, and are never thrown away with it */
export const isRefusedWords = (press: Press) =>
  press.refused !== undefined && Boolean(wordsIn(press)?.text.trim());

/** the first of them on this drawing, once all he wrote there is answered; several of them, each written over the one before, are one: his last words, over what he saw first */
export const refusedWords = (
  presses: readonly Press[],
  home: string,
): RefusedWords | undefined => {
  const mine = presses.filter((press) => press.design === home);

  for (const press of mine) {
    if (!isRefusedWords(press)) continue;
    const first = wordsIn(press);
    if (!first) continue;
    const { to } = first;
    let all: readonly Press[] =
      to.is === 'old' ? onPart(mine, to.part) : [ press ];
    if (all.some(({ refused }) => refused === undefined)) continue;
    if (to.is === 'old') all = chainFrom(all, press);
    const last = all.at(-1) ?? press;
    // he typed back what stood there: there is nothing left of his to ask about
    if (to.is === 'old' && wordsIn(last)?.text === to.was)
      return { presses: all };
    // he cleared them later on: that alone is told
    if (!isRefusedWords(last)) return { presses: all.slice(0, -1) };
    const places = all.map(({ place }) => place);
    const keys = stepKeysOf(
      mine.filter(
        ({ behind }) => behind !== undefined && places.includes(behind),
      ),
    );

    return {
      presses: all,
      words:   {
        refused: `${ last.refused }${ keys && `, and the ${ keys } after it was not done` }`,
        text:    wordsIn(last)?.text ?? '',
        to,
      },
    };
  }

  return undefined;
};

/** the refused ones that the words he wrote now were built on: he has gone past them */
export const refusedBefore = (
  presses: readonly Press[],
  home: string,
  { part, was }: { part: string; was: string },
): readonly Press[] => {
  const before: Press[] = [];
  let seen = was;

  for (const press of onPart(
    presses.filter(({ design }) => design === home),
    part,
  ).toReversed()) {
    const words = wordsIn(press);
    if (press.refused === undefined || words?.text !== seen) continue;
    before.push(press);
    if (words.to.is === 'old') seen = words.to.was;
  }

  return before;
};

const onPart = (presses: readonly Press[], part: string) =>
  presses.filter((one) => {
    const words = wordsIn(one);

    return words?.to.is === 'old' && words.to.part === part;
  });
/** this one, and each that was written over the one before it */
const chainFrom = (presses: readonly Press[], first: Press) => {
  const chain = [ first ];

  for (const press of presses.slice(presses.indexOf(first) + 1)) {
    const words = wordsIn(press);
    const last = chain.at(-1);
    if (last && words?.to.is === 'old' && words.to.was === wordsIn(last)?.text)
      chain.push(press);
  }

  return chain;
};

const wordsIn = (press: Press): { text: string; to: To } | undefined => {
  if (press.call !== 'edit') return undefined;
  const { body } = press;
  if (body.does === 'change') {
    const { text } = body.set;

    return text === undefined
      ? undefined
      : {
          text: typeof text === 'string' ? text : '',
          to:   { is: 'old', part: body.part, was: body.was ?? '' },
        };
  }
  if (body.does !== 'add') return undefined;
  const text = body.part.text ?? '';
  if (body.kind === 'arrow') {
    const { from, fromAt, line, to, toAt } = body.part;

    return {
      text,
      to: {
        from,
        is: 'arrow',
        to,
        ...(fromAt && { fromAt }),
        ...(line && { line }),
        ...(toAt && { toAt }),
      },
    };
  }
  if (body.kind === 'screen' || !body.part.at) return undefined;
  const { at, in: into, size } = body.part;

  const takes = body.kind === 'section' ? body.takes : undefined;

  return {
    text,
    to: {
      at,
      in:   into,
      is:   'new',
      kind: body.kind,
      size,
      ...(takes && size && { round: { size, takes } }),
    },
  };
};

type Pair = [number, number];
/** a section round parts that are there: which ones, and how large it is in the file, for he may see it larger */
export interface Round {
  size:  Pair;
  takes: readonly string[];
}
/** what the words were for, as a line of the drawing takes it */
export type To =
  | {
      /** its place in the file */
      at:     Pair;
      in?:    string | undefined;
      is:     'new';
      kind:   'box' | 'circle' | 'section' | 'text';
      /** none for one that is as large as its words */
      size?:  Pair | undefined;
      round?: Round | undefined;
    }
  | {
      /** a new arrow, and the parts it joins */
      from:    string;
      fromAt?: EndPlace | undefined;
      is:      'arrow';
      line?:   Arrow[ 'line' ];
      to:      string;
      toAt?:   EndPlace | undefined;
    }
  | {
      is:   'old';
      part: string;
      /** what it said when he began */
      was:  string;
    };

interface RefusedWords {
  /** they are done with once the words stand in their line */
  presses: readonly Press[];
  words?:  { refused: string; text: string; to: To };
}
