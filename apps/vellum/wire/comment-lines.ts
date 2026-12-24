import { z } from 'zod';

import { commentWrite } from './comments.ts';

/** a line of a comments' file: everything said or done, in the order it came. Lines are only ever added */

const by = { at: z.string(), author: z.string(), id: z.string() };
const some = z.array(z.number().int().positive());

const [ open, ...others ] = commentWrite.options;
const said = z.discriminatedUnion('kind', [
  /** the server gives the number, and never the same one again */
  open.extend({ ...by, comment: z.number().int().positive() }),
  others[ 0 ].extend(by),
  others[ 1 ].extend(by),
  others[ 2 ].extend(by),
  others[ 3 ].extend(by),
  others[ 4 ].extend(by),
  others[ 5 ].extend(by),
  others[ 6 ].extend(by),
]);
export const commentLine = z.discriminatedUnion('kind', [
  ...said.options,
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
  z.object({ ...by, handover: z.string(), kind: z.literal('printed') }),
  /** dima handed over all he had said on `comments`; `done` are the ones other agents resolved since the last handover */
  z.object({
    ...by,
    comments: some,
    done:     some,
    handover: z.string(),
    kind:     z.literal('sent'),
  }),
]);

export const DIMA = 'dima';
/** the agent a handover goes to */
export const DESIGNER = 'designer';

export type CommentLine = z.infer<typeof commentLine>;
