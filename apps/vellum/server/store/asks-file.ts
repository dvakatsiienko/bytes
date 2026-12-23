import { join } from 'node:path';
import { z } from 'zod';

import { inJobs } from '../inside.ts';
import { boardFile } from './boards.ts';
import { readJson, writeJson } from './json-file.ts';
import { threadOf } from './log.ts';
import type { Log } from './log.ts';

/** `asks.json`: the designer writes it, the app only stamps rounds into it */

const askId = z.string().regex(/^ask-\d+$/u, 'an ask id is ask-<n>');

const askSchema = z.object({
  /** written before the log held it; still read, so an ask applied back then is never «moved» */
  applied:   z.object({ at: z.string(), in: z.string() }).optional(),
  board:     boardFile,
  id:        askId,
  kind:      z.enum([ 'pick', 'confirm', 'compare', 'open' ]),
  options:   z.array(z.string()).max(9).default([]),
  question:  z.string(),
  /** index into `options` */
  recommend: z.number().int().nonnegative().optional(),
  /** the round that first asked it, stamped by `vellum round` */
  round:     z.number().int().positive().optional(),
  /** written before the log held it; read once, by the import */
  seen:      z.string().optional(),
  why:       z.string().optional(),
});

const asksSchema = z.object({
  asks:   z.array(askSchema),
  /** the boards folder, relative to the job */
  boards: z.string(),
  /** the round `vellum round` already announced */
  pushed: z.number().int().optional(),
  round:  z.number().int().positive(),
});

export const readAsks = async (jobDir: string) =>
  asksSchema.parse(
    await readJson(inJobs(jobDir, join(jobDir, 'asks.json')), undefined),
  );

export const writeAsks = (jobDir: string, asks: Asks) =>
  writeJson(inJobs(jobDir, join(jobDir, 'asks.json')), asks);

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

export type Asks = z.infer<typeof asksSchema>;
export type Ask = z.infer<typeof askSchema>;
