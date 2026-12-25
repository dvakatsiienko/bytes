import { z } from 'zod';

import { addressBody, markWord, nearKept } from './comments.ts';
import { pictureName } from './pictures.ts';

/**
 * A line of a comments' file: everything said or done, in the order it came.
 * Lines are only ever added. What stands here is held to its types alone: a
 * limit on what may be written (`commentWrite`) must never make old words unreadable.
 */

const by = {
  at:     z.string(),
  author: z.string(),
  id:     z.string(),
  /** the ones of its numbers that its writer knew two comments had: they mean the first */
  twins:  z.array(z.number()).optional(),
};
const comment = z.number().int().positive();
const some = z.array(comment);
const asks = z.object({ pick: z.string().optional() }).optional();
/** a name is a file's too, so one that is none leads nowhere; the words stay */
const pictures = z
  .array(z.string())
  .transform((names) =>
    names.filter((name) => pictureName.safeParse(name).success),
  )
  .optional();
const saw = z.number().optional();
const text = z.string();

export const commentLine = z.discriminatedUnion('kind', [
  z.object({
    ...by,
    address: addressBody,
    ask:     z
      .object({ id: z.string(), question: z.string(), round: z.number() })
      .optional(),
    asks,
    board:   z.string(),
    /** the server gives the number; two servers may give one at the same moment: `addLine` tells them apart */
    comment,
    drawing: z.number().optional(),
    kind:    z.literal('open'),
    near:    nearKept.optional(),
    pictures,
    spot:    z
      .union([
        z.object({ part: z.string() }),
        z.object({
          at: z.tuple([ z.number(), z.number() ]),
          in: z.string().optional(),
        }),
      ])
      .optional(),
    text,
  }),
  z.object({ ...by, comment, kind: z.literal('reword'), pictures, text }),
  z.object({
    ...by,
    asks,
    comment,
    kind: z.literal('reply'),
    mark: markWord.optional(),
    pictures,
    saw,
    text,
  }),
  z.object({ ...by, comment, kind: z.literal('resolve'), pictures, saw, text }),
  z.object({ ...by, comment, kind: z.literal('reopen'), saw }),
  z.object({ ...by, comment, kind: z.literal('remove'), saw }),
  z.object({ ...by, comment, kind: z.literal('looked'), saw }),
  z.object({ ...by, comment, kind: z.literal('restore') }),
  /** an agent took these on */
  z.object({ ...by, comments: some, kind: z.literal('claim') }),
  /** an agent was given these to read, whole */
  z.object({
    ...by,
    comments: some,
    kind:     z.literal('read'),
    /** as they were handed over: dima said more since, and the agent has that still to read */
    stale:    z.literal(true).optional(),
  }),
  /** a link that leads to these went out */
  z.object({ ...by, comments: some, kind: z.literal('linked') }),
  /** an agent's `wait` on a canvas printed that handover */
  z.object({
    ...by,
    handover:    z.string(),
    /** before its drawing was renamed: a `wait` that runs under the new name never knew of it */
    isOfOldName: z.literal(true).optional(),
    kind:        z.literal('printed'),
  }),
  /** dima handed over all he had said on `comments`; `done` are the ones other agents resolved since the last handover */
  z.object({
    ...by,
    comments: some,
    done:     some,
    /** on a canvas, his edits it tells of: after `from`, up to `to` */
    drawn:    z.object({ from: z.string().optional(), to: z.string() }).optional(),
    handover: z.string(),
    kind:     z.literal('sent'),
  }),
]);

export const DIMA = 'dima';
/** the agent a handover goes to */
export const DESIGNER = 'designer';

export type CommentLine = z.infer<typeof commentLine>;
