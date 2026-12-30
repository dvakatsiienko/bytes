import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';

import { DECISION_FILES, DECISION_ID, inOurNames } from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { inDesigns } from '../inside.ts';
import { swapIf } from '../write-whole.ts';
import { parseJson, readJson } from './json-file.ts';
import { threadOf } from './log.ts';
import type { Log } from './log.ts';
import { screenFile } from './screens.ts';

/** `decisions.json`, or `asks.json` from before: the designer writes it, the app only stamps rounds into it */

const decisionId = z
  .string()
  .regex(
    DECISION_ID,
    'a decision id is decision-<n>, or ask-<n> in an older list',
  );

const decisionSchema = z.object({
  /** written before the log held it; still read, so a decision applied back then is never «moved» */
  applied:   z.object({ at: z.string(), in: z.string() }).optional(),
  screen:    screenFile,
  id:        decisionId,
  kind:      z.enum([ 'pick', 'confirm', 'compare', 'open' ]),
  options:   z.array(z.string()).max(9).default([]),
  question:  z.string(),
  /** index into `options` */
  recommend: z.number().int().nonnegative().optional(),
  /** the round that first asked it, stamped by `vellum round` */
  round:     z.number().int().positive().optional(),
  why:       z.string().optional(),
});

const decisionsSchema = z.object({
  decisions: z.array(decisionSchema),
  /** the screens folder, relative to the design */
  screens:   z.string(),
  /** the round `vellum round` already announced */
  pushed:    z.number().int().optional(),
  round:     z.number().int().positive(),
});

/** its text in the names of today; a list under each name would leave one of them unread, and nobody would hear of it */
const oneListIn = (text: string) => {
  const isBoth =
    text.includes('"asks"') &&
    text.includes('"decisions"') &&
    bothLists.safeParse(jsonOf(text)).success;
  if (isBoth)
    throw new InputError(
      'the list stands under `asks` and under `decisions` in one file: put all of it under `decisions`',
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

export const readDecisions = async (designDir: string) =>
  decisionsSchema.parse(
    await readJson(
      inDesigns(designDir, decisionsPathOf(designDir)),
      undefined,
      oneListIn,
    ),
  );

/** the newer name counts, whichever of the two `DECISION_FILES` has the code write */
const NEWER_FIRST = [ 'decisions.json', 'asks.json' ];
const [ OUR_FILE ] = DECISION_FILES;
/** where the list lies */
const decisionsPathOf = (designDir: string) =>
  decisionsFilesOf(designDir)[ 0 ] ?? join(designDir, OUR_FILE);
/** with two of them the first one counts, and the other is named to whoever reads or announces the design */
export const decisionsFilesOf = (designDir: string) =>
  NEWER_FIRST.map((name) => join(designDir, name)).filter((path) =>
    existsSync(path),
  );
export const isDecisionsFile = (name: string | null | undefined) =>
  DECISION_FILES.some((file) => file === name);
/** the one that does not count, by name */
export const leftFileOf = (designDir: string) => {
  const [ , left ] = decisionsFilesOf(designDir);

  return left && basename(left);
};

/**
 * The app's own two fields, `round` and `pushed`, put into the file as it
 * stands; every other field is the designer's. He may save it at any moment:
 * `stamp` is asked again over what he saved, so his save is never undone.
 */
export const stampDecisions = async (
  designDir: string,
  stamp: (decisions: Decisions) => Promise<Decisions> | Decisions,
) => {
  for (let tries = 0; tries < MOST_TRIES; tries++) {
    const path = inDesigns(designDir, decisionsPathOf(designDir));
    const text = textNow(path);
    if (text === undefined) {
      // between the two steps of a save
      await setTimeout(20);
      continue;
    }
    const file = parseJson(path, text) as RawDecisions;
    const { decisions, pushed } = await stamp(
      decisionsSchema.parse(parseJson(path, oneListIn(text))),
    );
    if (pushed !== undefined) file.pushed = pushed;

    for (const [ index, { round }] of decisions.entries()) {
      const decision = (file.decisions ?? file.asks)?.[ index ];
      if (decision && round !== undefined) decision.round = round;
    }
    const next = `${ JSON.stringify(file, null, 2) }\n`;
    // nor stamped once another one counts
    const isStill = () =>
      decisionsPathOf(designDir) === path &&
      textNow(inDesigns(designDir, path)) === text;
    const beside = `${ path }.${ process.pid }.tmp`;
    if (await swapIf(path, next, isStill, () => {}, beside)) return;
  }
  const path = decisionsPathOf(designDir);
  if (textNow(path) === undefined)
    throw new InputError(`no ${ basename(path) } at ${ path }`);
  throw new InputError(
    `${ basename(path) } is being saved over and over: try again once it rests`,
  );
};
const MOST_TRIES = 20;
const textNow = (path: string) =>
  existsSync(path) ? readFileSync(path, 'utf8') : undefined;

/** every decision gets the round that first asked it, so it can tell a cleared round from an open question */
export const stampRounds = (decisions: Decisions, log: Log): Decisions => ({
  ...decisions,
  decisions: decisions.decisions.map((decision) => ({
    ...decision,
    round:
      decision.round ??
      threadOf(log, decision, decisions.round)?.replies[ 0 ]?.round ??
      decisions.round,
  })),
});

/** as the designer wrote it, with whatever else he keeps in it */
interface RawDecisions {
  asks?:      Record<string, unknown>[];
  decisions?: Record<string, unknown>[];
  pushed?:    number;
}

export type Decisions = z.infer<typeof decisionsSchema>;
export type Decision = z.infer<typeof decisionSchema>;
