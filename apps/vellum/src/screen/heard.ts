import { z } from 'zod';

import type { Address, FromScreen } from '../../wire/index.ts';
import { addressBody } from '../../wire/index.ts';

/**
 * What a screen said, held to its shape: its script is somebody's, so any line can
 * be false, too long or no line at all. Undefined for anything but one of ours.
 */
export const heardFrom = (data: unknown): FromScreen | undefined => {
  const { data: said } = fromScreen.safeParse(data);

  return said;
};

/** in the screen's own px; no screen is as large */
const FAR = 100_000;
const MOST_WORDS = 20_000;
const MOST_MARKS = 5000;

const place = z.number().min(-FAR).max(FAR);
const size = z.number().min(0).max(FAR);
const box = z.object({ h: size, radius: size, w: size, x: place, y: place });
const count = z.number().int().nonnegative();
const short = z.string().max(20);

/** words an element was found by: a comment keeps them, and no element needs more to be found again */
const cut = (address: Address): Address => {
  const {
    around,
    beside,
    kind,
    label,
    name,
    number,
    path,
    spoken,
    steps,
    text,
  } = address;

  return {
    ...address,
    around: first(around),
    beside: { tag: first(beside.tag), words: first(beside.words) },
    kind:   first(kind),
    label:  first(label),
    name:   first(name),
    // it is printed to an agent: only one of ours, never words
    number: number !== undefined && NUMBER.test(number) ? number : undefined,
    path:   {
      id:    first(path.id),
      name:  first(path.name),
      tags:  first(path.tags),
      words: first(path.words),
    },
    ...(spoken === undefined ? {} : { spoken: first(spoken) }),
    steps: first(steps),
    text:  first(text),
  };
};
const NUMBER = /^[a-z][\da-z]{5}$/u;
const first = (words: string) => words.slice(0, MOST_WORDS);

const fromScreen = z.discriminatedUnion('is', [
  z.object({
    drawn: z.array(z.tuple([ count, z.boolean() ])).max(MOST_MARKS),
    is:    z.literal('boxes'),
    marks: z.array(z.tuple([ count, box ])).max(MOST_MARKS),
    pin:   box.nullable(),
    watch: count,
  }),
  z.object({
    address: addressBody
      .refine(({ alike, place: turn, rival, shared, twins }) =>
        [ alike, turn, rival, shared, twins ].every(
          (one) => one >= -1 && one <= FAR,
        ),
      )
      .transform(cut)
      .optional(),
    ask: count,
    box: box.nullable(),
    is:  z.literal('element'),
  }),
  z.object({ is: z.literal('files'), isOver: z.boolean() }),
  z.object({
    is:       z.literal('here'),
    isLoaded: z.boolean(),
    path:     z.string().max(2000),
  }),
  z.object({
    code:   short,
    is:     z.literal('key'),
    key:    short,
    repeat: z.boolean(),
  }),
]);
