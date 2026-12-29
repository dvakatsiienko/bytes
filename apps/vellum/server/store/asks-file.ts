import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';

import { ASK_FILES, ASK_ID, inOurNames } from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { inDesigns } from '../inside.ts';
import { swapIf } from '../write-whole.ts';
import { parseJson, readJson } from './json-file.ts';
import { threadOf } from './log.ts';
import type { Log } from './log.ts';
import { screenFile } from './screens.ts';

/** `asks.json`, or `decisions.json`: the designer writes it, the app only stamps rounds into it */

const askId = z.string().regex(ASK_ID, 'an ask id is ask-<n>');

const askSchema = z.object({
  /** written before the log held it; still read, so an ask applied back then is never «moved» */
  applied:   z.object({ at: z.string(), in: z.string() }).optional(),
  screen:    screenFile,
  id:        askId,
  kind:      z.enum([ 'pick', 'confirm', 'compare', 'open' ]),
  options:   z.array(z.string()).max(9).default([]),
  question:  z.string(),
  /** index into `options` */
  recommend: z.number().int().nonnegative().optional(),
  /** the round that first asked it, stamped by `vellum round` */
  round:     z.number().int().positive().optional(),
  why:       z.string().optional(),
});

const asksSchema = z.object({
  asks:    z.array(askSchema),
  /** the screens folder, relative to the design */
  screens: z.string(),
  /** the round `vellum round` already announced */
  pushed:  z.number().int().optional(),
  round:   z.number().int().positive(),
});

/** its text in the names of today; a list under each name would leave one of them unread, and nobody would hear of it */
const oneListIn = (text: string) => {
  const isBoth =
    text.includes('"asks"') &&
    text.includes('"decisions"') &&
    bothLists.safeParse(jsonOf(text)).success;
  if (isBoth)
    throw new InputError(
      'the list stands under `asks` and under `decisions` in one file: put all of it under one of them',
    );

  return inOurNames(text);
};
const bothLists = z.object({
  asks:      z.array(z.unknown()),
  decisions: z.array(z.unknown()),
});
/** what is no json is told of by its reader */
const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const readAsks = async (designDir: string) =>
  asksSchema.parse(
    await readJson(
      inDesigns(designDir, asksPathOf(designDir)),
      undefined,
      oneListIn,
    ),
  );

const [ OUR_FILE, OTHER_FILE ] = ASK_FILES;
/** where the list lies: `decisions.json` before `asks.json`, whichever of the two the code writes */
const asksPathOf = (designDir: string) =>
  asksFilesOf(designDir)[ 0 ] ?? join(designDir, OUR_FILE);
/** with two of them the first one counts, and the other is named to whoever reads or announces the design */
export const asksFilesOf = (designDir: string) =>
  [ OUR_FILE, OTHER_FILE ]
    .toSorted((a, b) => b.localeCompare(a))
    .map((name) => join(designDir, name))
    .filter((path) => existsSync(path));
export const isAsksFile = (name: string | null | undefined) =>
  name === OUR_FILE || name === OTHER_FILE;
/** the one that does not count, by name */
export const leftFileOf = (designDir: string) => {
  const [ , left ] = asksFilesOf(designDir);

  return left && basename(left);
};

/**
 * The app's own two fields, `round` and `pushed`, put into the file as it
 * stands; every other field is the designer's. He may save it at any moment:
 * `stamp` is asked again over what he saved, so his save is never undone.
 */
export const stampAsks = async (
  designDir: string,
  stamp: (asks: Asks) => Promise<Asks> | Asks,
) => {
  for (let tries = 0; tries < MOST_TRIES; tries++) {
    const path = inDesigns(designDir, asksPathOf(designDir));
    const text = textNow(path);
    if (text === undefined) {
      // between the two steps of a save
      await setTimeout(20);
      continue;
    }
    const file = parseJson(path, text) as RawAsks;
    const { asks, pushed } = await stamp(
      asksSchema.parse(parseJson(path, oneListIn(text))),
    );
    if (pushed !== undefined) file.pushed = pushed;

    for (const [ index, { round }] of asks.entries()) {
      const ask = (file.asks ?? file.decisions)?.[ index ];
      if (ask && round !== undefined) ask.round = round;
    }
    const next = `${ JSON.stringify(file, null, 2) }\n`;
    // nor stamped once another one counts
    const isStill = () =>
      asksPathOf(designDir) === path &&
      textNow(inDesigns(designDir, path)) === text;
    const beside = `${ path }.${ process.pid }.tmp`;
    if (await swapIf(path, next, isStill, () => {}, beside)) return;
  }
  const path = asksPathOf(designDir);
  if (textNow(path) === undefined)
    throw new InputError(`no ${ basename(path) } at ${ path }`);
  throw new InputError(
    `${ basename(path) } is being saved over and over: try again once it rests`,
  );
};
const MOST_TRIES = 20;
const textNow = (path: string) =>
  existsSync(path) ? readFileSync(path, 'utf8') : undefined;

/** every ask gets the round that first asked it, so it can tell a cleared round from an open question */
export const stampRounds = (asks: Asks, log: Log): Asks => ({
  ...asks,
  asks: asks.asks.map((ask) => ({
    ...ask,
    round:
      ask.round ??
      threadOf(log, ask, asks.round)?.replies[ 0 ]?.round ??
      asks.round,
  })),
});

/** as the designer wrote it, with whatever else he keeps in it */
interface RawAsks {
  asks?:      Record<string, unknown>[];
  decisions?: Record<string, unknown>[];
  pushed?:    number;
}

export type Asks = z.infer<typeof asksSchema>;
export type Ask = z.infer<typeof askSchema>;
