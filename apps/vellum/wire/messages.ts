import { z } from 'zod';

/** what the page, the server and the command say to each other */

/** dima's answer to one ask: a pick, a note, or both */
export const answerBody = z.object({
  id:       z.string(),
  /** false when the note is only saved, on leaving the line; it answers nothing */
  isAnswer: z.boolean().optional(),
  /** made by the page: the same save tried again adds nothing */
  key:      z.string().min(1).optional(),
  /** a note to add to the thread, or '' for none */
  note:     z.string(),
  /** the words of the picked option as the page showed them */
  option:   z.string().optional(),
  /** the option to pick, or null to keep the current pick */
  pick:     z.number().int().nonnegative().nullable(),
  /** the question as the page showed it */
  question: z.string().optional(),
});
export const reopenBody = z.object({ id: z.string() });

/** the designer's side: the answer it was given is seen, or applied in a board version */
export const markBody = z.discriminatedUnion('as', [
  z.object({ as: z.literal('seen'), id: z.string() }),
  z.object({
    as:      z.literal('applied'),
    id:      z.string(),
    version: z.string().min(1),
  }),
]);
/** a `wait` printed this `sent` line; the pid is the waiting command's, never the server's */
export const deliveredBody = z.object({
  pid:  z.number().int().positive(),
  sent: z.string(),
});

export type AnswerInput = z.infer<typeof answerBody>;

export type AskState = 'open' | 'answered' | 'seen' | 'applied' | 'cleared';

export type Mark = z.infer<typeof markBody>;

/** what a clear did: the rounds in the Trash, and the ones that stay with the reason */
export interface Cleared {
  cleared: number[];
  kept:    { round: number; why: string }[];
}

/** where an ask's answer stands now */
export interface Answer {
  notes:  { at: string; text: string }[];
  /** index into today's `options`; null for no pick, or one the designer took away */
  pick:   number | null;
  /** the picked option's words */
  picked: string | null;
}

/** an ask as the page shows it */
export interface AskView {
  answer:     Answer | undefined;
  /** the board version the answer landed in */
  applied:    { in: string } | undefined;
  board:      string;
  id:         string;
  isMoved:    boolean;
  /** a change waits for the next handover */
  isStaged:   boolean;
  kind:       'pick' | 'confirm' | 'compare' | 'open';
  options:    string[];
  question:   string;
  /** index into `options` */
  recommend?: number | undefined;
  /** the round that first asked it */
  round?:     number | undefined;
  state:      AskState;
  why?:       string | undefined;
}

export interface BoardView {
  file:  string;
  h:     number;
  name:  string;
  rev:   string;
  title: string;
  w:     number;
  x:     number;
  y:     number;
}

export interface JobView {
  asks:   AskView[];
  boards: BoardView[];
  name:   string;
  round:  number;
  /** every handover so far, oldest first */
  sent: {
    at:    string;
    by:    'all answered' | 'send to designer';
    round: number;
  }[];
  title:            string;
  /** the asks changed since the last handover */
  unsent:           string[];
  /** staged answers whose ask an earlier round held; the next handover takes them too */
  unsentFromBefore: number;
  /** staged answers of moved asks; they wait for their pin */
  unsentMoved:      number;
}

/** `GET /api/health`: which server this is, and which code it runs */
export interface Health {
  app:     'vellum';
  /** a hash of the server's source as it was at the start; another one on disk means a restart is due */
  code:    string;
  /** the folder that holds the jobs */
  jobs:    string;
  pid:     number;
  started: string;
}
