import { z } from 'zod';

import type { Address } from './address.ts';
import { agentName, isArrow, kindOf, partId, sectionId } from './blueprint.ts';
import type { Part } from './blueprint.ts';
import type { Comment } from './comment-state.ts';
import { isSameDecision } from './decision-id.ts';
import { isLoose } from './loose-end.ts';
import type { DesignView } from './messages.ts';
import { whereTheyPart } from './one-line.ts';
import { pictureName } from './pictures.ts';

/** a comment on one element of a screen, dima's or an agent's, and what is said under it */

/** its types alone: old lines are read by it too */
export const addressBody: z.ZodType<Address> = z.object({
  alike:   z.number(),
  around:  z.string(),
  beside:  z.object({ tag: z.string(), words: z.string() }),
  isAlone: z.boolean(),
  kind:    z.string(),
  label:   z.string(),
  name:    z.string(),
  number:  z.string().optional(),
  path:    z.object({
    id:    z.string(),
    name:  z.string(),
    tags:  z.string(),
    words: z.string(),
  }),
  place:  z.number(),
  rival:  z.number(),
  shared: z.number(),
  spoken: z.string().optional(),
  steps:  z.string(),
  text:   z.string(),
  twins:  z.number(),
});

/** where a comment on a blueprint sits: on a part or an arrow, or on an empty spot, from the corner of its section or of the blueprint */
const blueprintSpot = z.union([
  z.strictObject({ part: partId }),
  z.strictObject({
    at: z.tuple([ z.number(), z.number() ]),
    in: sectionId.optional(),
  }),
]);
const edge = z.union([ z.literal(0), z.literal(1) ]);
/** the part an empty spot stood nearest to as it was pressed: from its left or right and its top or bottom edge, and how far */
const nearPart = z.object({
  from: z.tuple([ edge, edge ]),
  off:  z.tuple([ z.number(), z.number() ]),
  part: z.string(),
});
/** the same in a line of the log: `gone` when it went before the drawing got the name it has now, so that no log here knows it */
export const nearKept = nearPart.extend({
  gone: z.object({ part: z.string(), spoken: z.string() }).optional(),
});
/** `b4`, `40,80`, `40,80 in s1` */
export const sayPlace = (spot: BlueprintSpot) =>
  'part' in spot
    ? spot.part
    : `${ spot.at.map(Math.round).join() }${ spot.in === undefined ? '' : ` in ${ spot.in }` }`;

/** the same empty spot, once the corner it is counted from went out by so much */
export const spotMoved = (
  spot: Extract<BlueprintSpot, { at: unknown }>,
  [ x, y ]: readonly [number, number],
) => ({
  ...spot,
  at: [ spot.at[ 0 ] + x, spot.at[ 1 ] + y ] satisfies [number, number],
});

/** the same for dima, who sees no ids: «the log», «arrow from the log to you: told», «empty spot in home» */
export const spokenPlace = (
  parts: ReadonlyMap<string, Part>,
  spot: BlueprintSpot,
) => {
  const nameOf = (id: string) => {
    if (isLoose(id)) return 'nowhere yet';
    const text = parts.get(id)?.text?.split('\n', 1)[ 0 ] ?? '';
    const short = text.length > LONG ? `${ text.slice(0, LONG).trim() }…` : text;
    const kind = kindOf(id);
    if (short === '') return `a ${ kind } with no words`;

    return kind === 'section' ? `section ${ short }` : short;
  };
  if (!('part' in spot))
    return `empty spot ${ spot.in === undefined ? 'of the blueprint' : `in ${ nameOf(spot.in) }` }`;
  const part = parts.get(spot.part);
  if (!part || !isArrow(part)) return nameOf(spot.part);

  return `arrow from ${ nameOf(part.from) } to ${ nameOf(part.to) }${ part.text ? `: ${ nameOf(spot.part) }` : '' }`;
};
const LONG = 40;

const comment = z.number().int().positive();
/** far above any typed words; it stops a pasted file */
const text = z.string().trim().max(20_000);
const words = text.min(1);
/** made by the writer: the same write tried again adds nothing */
const id = z.string().min(1);
/** how many words of agents dima saw on it as he pressed: a press that waited for hours may meet more */
const saw = z.number().int().nonnegative().optional();

/** dima's, by name; the server has each before the words come. An older build reads the words alone */
const pictures = z.array(pictureName).optional();

/** an agent asks him: he can tick it, ask for another round, or write. Its own pick is what a tick says yes to */
const asks = z.object({
  pick: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .refine((pick) => !UNSEEN.test(pick.replaceAll(IN_EMOJI, '')), {
      message:
        'it holds a mark that nobody can see, so he could not tell what he ticks',
    })
    .optional(),
});
const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/u;
/** these two make an emoji whole */
const IN_EMOJI = /\u200D|\uFE0F/gu;
/** his word on one that asks; `off` takes the last one back */
export const markWord = z.enum([ 'tick', 'replay', 'off' ]);

/** a mark with no words of his: an older build reads these as his answer */
export const wordsOfMark = (
  is: z.infer<typeof markWord>,
  pick: string | undefined,
) => {
  if (is === 'tick') return pick === undefined ? 'yes' : `yes: ${ pick }`;

  return is === 'replay'
    ? 'another round, please'
    : 'not yet, I take that back';
};

/** the comments one handover took; printed again, nothing of it is written down as read */
export const handedOverBody = z.object({
  handover: z.string(),
  isAgain:  z.boolean().optional(),
});

/** the decision it was written from, one dima could not answer in place: its pin was gone. An id can be used again, so its question tells which; reworded in the round he answered it in, it is the same one still */
const decisionSaidOn = z.object({
  id:       z.string().max(40),
  question: z.string().max(20_000),
  round:    z.number().int(),
});

/** what may be written about comments, by dima and by an agent alike; the store says who may do what */
const commentWrite = z.discriminatedUnion('kind', [
  z.object({
    address:  addressBody,
    decision: decisionSaidOn.optional(),
    asks:     asks.optional(),
    screen:   z.string(),
    /** which of the drawings that had the blueprint's name, from 0; the server says it */
    drawing:  z.number().int().optional(),
    id,
    kind:     z.literal('open'),
    near:     nearPart.optional(),
    pictures,
    /** on a blueprint; `address` and `screen` say it in words then */
    spot:     blueprintSpot.optional(),
    text:     words,
  }),
  /** with no `pictures` it keeps the ones it has */
  z.object({ comment, id, kind: z.literal('reword'), pictures, text: words }),
  z.object({
    /** an agent's next round on one that asks, with its new pick */
    asks: asks.optional(),
    comment,
    id,
    kind: z.literal('reply'),
    mark: markWord.optional(),
    pictures,
    saw,
    text: words,
  }),
  /** `text` is '' for none */
  z.object({ comment, id, kind: z.literal('resolve'), pictures, saw, text }),
  z.object({ comment, id, kind: z.literal('reopen'), saw }),
  z.object({ comment, id, kind: z.literal('remove'), saw }),
  /** dima opened what an agent resolved, and left it again */
  z.object({ comment, id, kind: z.literal('looked'), saw }),
  /** dima took it back and wants it after all */
  z.object({ comment, id, kind: z.literal('restore') }),
]);

/** a note whose question is gone, as a comment: the server finds the element that still carries the decision's pin, or takes the whole screen */
const openAtPin = z.object({
  decision: decisionSaidOn.optional(),
  screen:   z.string(),
  id,
  kind:     z.literal('open at pin'),
  pin:      z.string(),
  text:     words,
});

/** `dima`, or the agent's own name */
const by = agentName;
export const commentsBody = z.object({
  by,
  writes: z.array(z.union([ openAtPin, commentWrite ])).min(1),
});
const [ , ...answers ] = commentWrite.options;
/** on a blueprint a comment is opened by its spot alone: the server says the rest */
export const blueprintCommentsBody = z.object({
  by,
  writes: z
    .array(
      z.discriminatedUnion('kind', [
        z.object({
          asks:    asks.optional(),
          /** the drawing he saw as he pressed the spot: another may have its name once the words land. An agent names none and means the one that is there */
          drawing: z.number().int().min(0).optional(),
          id,
          kind:    z.literal('open'),
          /** for an empty spot, as he saw the drawing; the server says it for one who sends none */
          near:    nearPart.optional(),
          pictures,
          /** the words of the part as he saw them when he pressed it: they may be others once his land */
          said:    z.string().optional(),
          spot:    blueprintSpot,
          text:    words,
        }),
        ...answers,
      ]),
    )
    .min(1),
});
/** a `wait` on a blueprint asks what it has not printed; with no `known` it just started */
export const handoversBody = z.object({
  by,
  known: z.array(z.string()).optional(),
});
export const printedBody = z.object({ by, handover: z.string() });

/** an agent takes every comment that waits for one */
export const claimBody = z.object({ by });
/** an agent reads: the comments it names, or all that are open */
export const readCommentsBody = z.object({
  by,
  comments: z.array(comment).optional(),
});

export type BlueprintSpot = z.infer<typeof blueprintSpot>;
export type Near = z.infer<typeof nearKept>;
export type BlueprintWrite = z.infer<
  typeof blueprintCommentsBody
>[ 'writes' ][ number ];
export type CommentWrite = z.infer<typeof commentWrite>;
/** what one call may hold */
export type AskedWrite = CommentWrite | z.infer<typeof openAtPin>;

/** what became of one write; a refusal stops no other write of the call */
export type Written =
  | { comment: number; id: string }
  | { id: string; why: string };

/** what an agent gets for a claim or a read */
export interface CommentsRead {
  /** the lines of the file that cannot be read, by place */
  broken:   readonly string[];
  comments: CommentView[];
  /** the ones another agent was on for ten minutes and never answered */
  lapsed:   readonly { by: string; comment: number }[];
}

/** what a handover took along beside the answers */
export interface HandedOver {
  /** other agents answered these since the handover before it, and they wait for dima */
  answered?: { by: string; comment: number }[];
  comments:  CommentView[];
  /** on a blueprint: what he drew since the one before it, a line a part, each told where it is told last */
  drawn?:    string[];
  /** other agents resolved these since the handover before it */
  resolved:  { by: string; comment: number }[];
}

/** did his words arrive: some are new, all were there when he called and one is still unread, or an agent read them all */
export type BlueprintArrival =
  | { at: string; is: 'called' | 'read' }
  | { comments: number; drawn?: number; is: 'new' };

/** how many of his last sends a read names: more than leave the page between two of them */
export const SENDS_TOLD = 50;

/** the comments of a blueprint, as its page shows them */
export interface BlueprintComments {
  /** lines of their file that nobody can read */
  brokenComments: string[];
  arrival?:       BlueprintArrival | undefined;
  comments:       CommentView[];
  /** his last sends, by the id of the press: one the server has is not laid over the drawing again */
  sends?:         readonly string[] | undefined;
  /** how many hold words of his that he has not sent */
  unsent:         number;
  /** how many parts he drew or changed since he last sent; none from a server that does not tell */
  unsentDrawn?:   number | undefined;
}

export interface BlueprintHandovers {
  /** every one there ever was, by its id */
  all:   string[];
  /** the ones to print, oldest first */
  fresh: (HandedOver & { handover: string })[];
}

type DecisionSaidOn = z.infer<typeof decisionSaidOn>;

export interface CommentWord {
  at:        string;
  by:        string;
  /** `remove` is on one alone that may not be the one he took back */
  kind:      'open' | 'remove' | 'reopen' | 'reply' | 'resolve';
  /** his word on what was asked; `text` is '' when he said nothing beside it */
  mark?:     z.infer<typeof markWord> | undefined;
  /** the agent proposed nothing, so his tick is no yes: his words with it, or before it, are the answer */
  isAnswer?: boolean | undefined;
  /** nobody can tell on which it was said: these comments had the same number */
  maybeOn?:  readonly number[] | undefined;
  /** an agent's own pick, for what it asks here */
  pick?:     string | undefined;
  /** by name for the page, by path for an agent */
  pictures?: readonly string[] | undefined;
  text:      string;
}

export type CommentStand =
  | 'read'
  | 'ready'
  | 'sent'
  | 'settled'
  | 'taken back'
  | 'waits'
  | 'with him';

export type CommentFold = Omit<
  Comment,
  | 'address'
  | 'decision'
  | 'asks'
  | 'screen'
  | 'isNew'
  | 'near'
  | 'number'
  | 'spot'
  | 'state'
  | 'twinOf'
  | 'words'
> & {
  /** his words that are on their way too: the page shows those apart */
  words?: CommentWord[] | undefined;
};

export interface CommentView {
  address:  Address;
  /** the part its empty spot held to is gone, so it stands where it was last */
  adrift?:  { part: string; spoken: string } | undefined;
  /** the decision it answers: he wrote it from there while the decision had no pin */
  decision: DecisionSaidOn | undefined;
  /** an agent asks him something here, and where his answer stands; none is a plain comment */
  asks?:
    | { is: 'open' | 'replay' | 'ticked'; pick?: string | undefined }
    | undefined;
  /** his last word is an answer to this agent */
  asker:      string | undefined;
  screen:     string;
  canRemove:  boolean;
  canReword:  boolean;
  /** the agent that is on it, until then */
  claim:      { by: string; until: string } | undefined;
  /** an agent resolved it, and dima has not looked yet */
  isNew:      boolean;
  /** what waits for the next handover answers the designer, whoever he answered since */
  isOwed:     boolean;
  /** the designer waits for his word on it, and no link told him so */
  isUnlinked: boolean;
  /** dima's words on it wait for the next handover */
  isUnsent:   boolean;
  /** all the rest of what its lines mean, so the page can lay a press of his over it; none from an older server */
  fold?:      CommentFold | undefined;
  /** what its empty spot holds to */
  near?:      Near | undefined;
  number:     number;
  /** where his last word is */
  stand:      CommentStand;
  /** where its element is in the screen's file; only the drawn screen knows an `unsure` one */
  place:      { is: 'here' | 'unsure' } | { is: 'moved'; why: string };
  /** the agents that were given all that is said on it */
  readBy:     readonly string[];
  /** what its part or element said when the comment was written; none when it says the same now, or is gone */
  saidThen?:  string | undefined;
  /** and what it says today, beside that */
  saysNow?:   string | undefined;
  /** where it sits on a blueprint */
  spot?:      BlueprintSpot | undefined;
  state:      'open' | 'resolved' | 'taken back';
  /** it was given this number too, at the same moment as another one, which has it now */
  twinOf?:    number | undefined;
  /** whose word it waits for */
  turn:       'agent' | 'dima' | 'nobody';
  /** what was said, oldest first; the first one opened it */
  words:      CommentWord[];
}

/** «it said ‹these› then»; on a screen today's words stand nowhere else beside it */
export const saySaidThen = (
  saidThen: string,
  saysNow: string,
  withToday: boolean,
  most: number,
) => {
  const [ then, now ] = whereTheyPart(saidThen, saysNow, most);
  const today =
    now === '' ? ', and has no words now' : `, and says «${ now }» now`;

  return `${ then === '' ? 'it had no words then' : `it said «${ then }» then` }${ withToday ? today : '' }`;
};

/** the decision a comment was written from is this one, in the round the design is in now */
export const isSaidOn = (
  about: DecisionSaidOn | undefined,
  decision: { id: string; question: string },
  round: number,
) =>
  about !== undefined &&
  isSameDecision(about.id, decision.id) &&
  isSameQuestion(about, { ...decision, round });

/** the same question as far as an answer goes: reworded in one round it is, its id used again in a later round is not */
export const isSameQuestion = (
  one: { question: string; round: number },
  other: { question: string; round: number },
) => one.question === other.question || one.round === other.round;

/** the comments that answer this decision, by number */
export const answeredIn = (
  decision: { id: string; question: string },
  { comments, round }: Pick<DesignView, 'comments' | 'round'>,
) =>
  comments.flatMap(({ decision: about, number }) =>
    isSaidOn(about, decision, round) ? [ number ] : [],
  );

/** for him and for an agent: why a comment has a number far above the others */
export const sayTwin = (twinOf: number) =>
  `it came at the same moment as #${ twinOf } and had that number too, so it has one of its own`;

/** for both: words that nobody can tell the comment of */
export const sayMaybeOn = (numbers: readonly number[]) =>
  `maybe said on #${ numbers.join(' or #') }: both had one number`;

/** he answered a question another agent opened: that one hears it with no send, and nobody else has to act on it */
export const isAnswerToOther = (
  { asker, words: [ first ] }: Pick<CommentView, 'asker' | 'words'>,
  reader: string,
) => asker !== undefined && asker !== reader && first?.by !== 'dima';

type Standing = Pick<
  CommentView,
  'asker' | 'isOwed' | 'isUnsent' | 'spot' | 'words'
>;

/** his word there is for the agent that asked and for nobody else: the designer has no part in it. On a blueprint there is no designer to tell it from */
export const isForAsker = (comment: Standing) =>
  comment.spot === undefined &&
  !comment.isOwed &&
  comment.words.every(({ by }) => by !== 'designer') &&
  isAnswerToOther(comment, 'designer');

/** the one rule for what a send takes: the count, the check, the send and the page all ask here */
export const waitsForSend = (comment: Standing) =>
  comment.isUnsent && !isForAsker(comment);
