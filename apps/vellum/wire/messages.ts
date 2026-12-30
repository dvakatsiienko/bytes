import { z } from 'zod';

import type { CommentView } from './comments.ts';
import type { DecisionStand, Told } from './decision-state.ts';

/** what the page, the server and the command say to each other */

const pressKey = z.string().min(1).optional();
/** the screen version he saw the answer applied in, '' for none: a press that waited for hours may meet a newer one */
const sawApplied = z.string().optional();

/** what dima says about one decision: a choice, a note, a tick, or all at once */
export const answerBody = z.object({
  id:      z.string(),
  /**
   * The tick: true makes the decision ready, false takes that back. Left out, any
   * change opens the decision, but one that brings back what the designer has.
   */
  isReady: z.boolean().optional(),
  /** made by the page, one a press: the same press heard twice does nothing the second time */
  key:     pressKey,
  /** a note to add to the thread, or '' for none */
  note:    z.string(),
  /** the notes these words stand in for: they stood in the line and he changed them, whether the designer has them or not */
  over:    z.array(z.string()).optional(),
  /** the words of the picked option as the page showed them */
  option:  z.string().optional(),
  /** the option to pick, one of the two words, or null to keep the current choice */
  pick:    z.union([
    z.number().int().nonnegative(),
    z.enum([ 'none', 'you decide' ]),
    z.null(),
  ]),
  /** the question as the page showed it */
  question: z.string().optional(),
  sawApplied,
  /** the tick wakes the designer too */
  sendNow:  z.boolean().optional(),
});
export const reopenBody = z.object({
  id:  z.string(),
  key: pressKey,
  sawApplied,
});
export const sendBody = z.object({
  key: pressKey,
});

/** `ask-1` for the last answer the designer was given, `ask-1@2` for its second one */
const decisionVersions = z.array(z.string()).min(1);
/** the designer's side: the answers it was given are applied in a screen version; `seen` is for one that read them with no `wait`, whose print says it */
export const markBody = z.discriminatedUnion('as', [
  z.object({ as: z.literal('seen'), decisions: decisionVersions }),
  z.object({
    as:        z.literal('applied'),
    decisions: decisionVersions,
    version:   z.string().min(1),
  }),
]);
/** a `wait` printed this `sent` line; the pid is the waiting command's, never the server's */
export const deliveredBody = z.object({
  pid:  z.number().int().positive(),
  sent: z.string(),
});

/** `replies --new` printed these decisions, each named by its last reply */
export const repliesReadBody = z.object({
  pid:     z.number().int().positive(),
  replies: z.array(z.string()),
});

export type AnswerInput = z.infer<typeof answerBody>;
export type ReopenInput = z.infer<typeof reopenBody>;
export type SendInput = z.infer<typeof sendBody>;

export type DecisionState =
  | 'open'
  | 'answered'
  | 'read'
  | 'applied'
  | 'cleared';

export type Mark = z.infer<typeof markBody>;

/** what a mark did: the decisions it marked, and the ones it could not, each with the reason */
export interface Marked {
  marked:  string[];
  refused: { decision: string; why: string }[];
}

/** what `vellum round` did: a round is announced once, and after that only comments no link told of */
export interface Announced extends NumberedScreens {
  /** the comments of the designer this link is the first to tell of */
  comments: number[];
  /** the decisions were announced before */
  isAgain:  boolean;
}

/** the screens that got hidden numbers when a round was announced, and the ones that could not */
export interface NumberedScreens {
  failed:  { screen: string; why: string }[];
  written: string[];
}

/** what a clear did: the rounds in the Trash, and the ones that stay with the reason */
export interface Cleared {
  cleared: number[];
  kept:    { round: number; why: string }[];
}

/** where a decision's answer stands now */
export interface Answer {
  /** the ones in force; `isSent`: a handover took it, so a change of it is told as one. Undefined for one the server refused */
  notes:     { at: string; id: string; isSent?: boolean; text: string }[];
  /** index into today's `options`; null for no pick, or one the designer took away */
  pick:      number | null;
  /** the picked option's words */
  picked:    string | null;
  /** he leaves the choice to the designer */
  youDecide: boolean;
}

/** a decision as the page shows it */
export interface DecisionView {
  answer:     Answer | undefined;
  /** the screen version the answer landed in */
  applied:    { in: string } | undefined;
  screen:     string;
  /** what a handover told the designer, the last of it */
  heard?:     Told | undefined;
  id:         string;
  isMoved:    boolean;
  kind:       'pick' | 'confirm' | 'compare' | 'open';
  options:    string[];
  /** the id its element carries on the screen: the other form of its own, maybe */
  pin?:       string | undefined;
  question:   string;
  /** index into `options` */
  recommend?: number | undefined;
  /** the round that first asked it */
  round?:     number | undefined;
  /** the lines on it, by id: a press the server has is not laid over it again */
  said?:      readonly string[] | undefined;
  /** the same against what the designer was told */
  stand:      DecisionStand;
  state:      DecisionState;
  /** what the designer reads of it at its next look */
  told?:      Told | undefined;
  why?:       string | undefined;
}

export interface ScreenView {
  /** against the round before, in the first one against the screens as it was announced; nothing from a server older than this */
  change?: 'changed' | 'new' | undefined;
  file:    string;
  h:       number;
  name:    string;
  rev:     string;
  title:   string;
  w:       number;
  x:       number;
  y:       number;
}

/** a design as the server of the build before tells it: a page of this one is open while the build is swapped, or put back */
export const viewInOurs = ({
  asks,
  comments,
  ...view
}: ToldView): DesignView => ({
  ...view,
  comments: comments.map(({ ask, ...comment }) =>
    ask === undefined ? comment : { ...comment, decision: ask },
  ),
  decisions: view.decisions ?? asks ?? [],
});
type ToldView = Omit<DesignView, 'decisions' | 'comments'> & {
  asks?:      DecisionView[];
  comments:   (CommentView & { ask?: CommentView[ 'decision' ] })[];
  decisions?: DecisionView[];
};

export interface DesignView {
  decisions:      DecisionView[];
  /** a second list lies in the design, and nothing of it is read */
  leftFile?:      string | undefined;
  /** where its screens are served, locked in */
  screenFiles:    string;
  screens:        ScreenView[];
  /** the lines of the comments' file that nobody can read, by place */
  brokenComments: readonly string[];
  /** the same of the rounds' files */
  brokenReplies:  readonly string[];
  /** by number; the ones dima took back are left out */
  comments:       CommentView[];
  /** whether a `wait` runs for the designer; the server adds it, and right after its start it can't know */
  listens?:       'no' | 'unknown' | 'yes';
  /** when a file of it last changed: a screen, a decision, or something somebody said */
  movedAt:        string;
  name:           string;
  round:          number;
  /** his last sends, by the id of the press: one the server has is not laid over the design again */
  sends?:         readonly string[] | undefined;
  /** every handover so far, oldest first */
  sent: {
    at:         string;
    by:         'all answered' | 'send to designer';
    /** it holds an answer the designer had in other words */
    isChange?:  boolean;
    /** a `wait` gave it to the designer */
    isPrinted:  boolean;
    printedAt?: string | undefined;
    round:      number;
  }[];
  /** answers no handover can take: their decisions have no pin, or no screen */
  stuck:            string[];
  title:            string;
  /** the decisions changed since the last handover */
  unsent:           string[];
  /** the comments with a word of his for the designer that no handover carried */
  unsentComments:   number;
  /** staged answers whose decision an earlier round held; the next handover takes them too */
  unsentFromBefore: number;
}

/** `GET /api/health`: which server this is, and which code it runs */
export interface Health {
  app:        'vellum';
  /** the repos whose drawings it writes, and where it keeps their edits */
  blueprints: { data?: string | undefined; repos: readonly string[] };
  /** the build of the page it hands out now; an open page of another one is old */
  page?:      string;
  /** a hash of the server's source as it was at the start; another one on disk means a restart is due */
  code:       string;
  /** the folder that holds the designs */
  designs:    string;
  pid:        number;
  started:    string;
}

/** the page's own answer says so when another page led the tab there */
export const LED_HERE = 'led-here';
