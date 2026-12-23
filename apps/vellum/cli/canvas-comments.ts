import { createHash } from 'node:crypto';

import { InputError } from '../server/errors.ts';
import {
  canvasApi,
  canvasHome,
  commentPath,
  commentsPath,
  sayPlace,
} from '../wire/index.ts';
import type {
  CanvasHandovers,
  CanvasSpot,
  CanvasView,
  CanvasWrite,
  Written,
} from '../wire/index.ts';
import {
  describeHandedOver,
  hintOnAsking,
  hintOnTopic,
} from './comment-words.ts';
import { checkAsks, runComments } from './comments.ts';
import type { asksOf, CommentDesk } from './comments.ts';
import { ensureServer, origin } from './ensure-server.ts';
import { inParts } from './in-parts.ts';
import { oneAtATime } from './one-at-a-time.ts';
import { sayInParts } from './say.ts';
import { warnBroken } from './words.ts';

/** the comments on a canvas, for any agent by its own name; the same words and turns as on a design job */

export const canvasComments = (
  { call, name }: Asking,
  by: string,
  {
    asks,
    section,
    words,
  }: {
    asks:    ReturnType<typeof asksOf>;
    section: string | undefined;
    words:   string[];
  },
) => {
  const desk: CommentDesk = {
    call: callOf(name),
    link: (comment) =>
      `${ origin }${ comment === undefined ? commentsPath(canvasHome(name)) : commentPath(canvasHome(name), comment) }`,
    open: (who, said, asking) =>
      open({ call, name }, desk, who, section, said, asking),
    post: (what, body) => call(canvasApi(name, what), body),
  };

  return runComments(desk, by, words, asks);
};

const callOf = (name: string) => `bun run vellum canvas ${ name } comments`;

/** a comment of its own, on a part or on an empty spot */
const open = async (
  { call, name }: Asking,
  desk: CommentDesk,
  by: string,
  section: string | undefined,
  [ where = '', ...said ]: string[],
  asks: ReturnType<typeof asksOf>,
) => {
  const text = said.join(' ').trim();
  if (where === '' || text === '')
    throw new Error(
      `${ desk.call } open --as <name> <id|x,y> <your words>, and --in s1 for a spot in a section`,
    );
  const at = /^(?<x>-?\d+),(?<y>-?\d+)$/u.exec(where)?.groups;
  if (section !== undefined && !at)
    throw new Error('--in goes with a spot, like 40,80');
  const spot: CanvasSpot = at
    ? {
        at: [ Number(at.x), Number(at.y) ],
        ...(section === undefined ? {} : { in: section }),
      }
    : { part: where };
  const { comments } = await call<CanvasView>(canvasApi(name));
  // the same words on the same spot again, a call run twice, are the same comment until it is resolved or its place is gone
  const closed = comments.filter(
    ({ board, place, state, words: [ first ] }) =>
      (state !== 'open' || place.is !== 'here') &&
      first?.by === by &&
      first.text === text &&
      board === sayPlace(spot),
  ).length;
  const id = createHash('sha1')
    .update(JSON.stringify([ by, spot, text, closed ]))
    .digest('hex');
  const [ written ] = await desk.post<Written[]>('comments', {
    by,
    writes: [
      {
        ...(asks ? { asks } : {}),
        id,
        kind: 'open',
        spot,
        text,
      } satisfies CanvasWrite,
    ],
  });
  if (!written || 'why' in written)
    throw new InputError(`not opened: ${ written?.why }`);
  checkAsks(comments, written.comment, asks);
  console.log(
    `vellum: #${ written.comment } is on ${ sayPlace(spot) }: ${ desk.link(written.comment) }${ hintOnTopic(text) }${ asks ? '' : hintOnAsking(text) }`,
  );
};

/** a block each time dima calls, until stopped; all he said since the one before is in it */
export const waitOnCanvas = async ({ call, name }: Asking, by: string) => {
  /** what needs no print any more; nothing yet as it starts */
  let known: string[] | undefined;
  const check = oneAtATime(async () => {
    const { all, fresh } = await call<CanvasHandovers>(
      canvasApi(name, 'handovers'),
      { by, known },
    );
    const printed = all.filter(
      (one) => !fresh.some(({ handover }) => handover === one),
    );
    known = printed;

    for (const { handover, ...handed } of fresh) {
      const items = describeHandedOver(handed, callOf(name), by, 'the drawing');
      // a later one tells all of it
      if (items.length > 0)
        await sayInParts(
          inParts(items, `all that is open: ${ callOf(name) } --as ${ by }`),
        );
      printed.push(handover);
      // said only now: a wait that dies while it prints prints it again
      await call(canvasApi(name, 'printed'), { by, handover });
    }
  });
  const { brokenComments } = await call<CanvasView>(canvasApi(name));
  warnBroken(brokenComments);
  console.error(`vellum: waiting until dima calls on ${ name }`);
  let said = '';

  for (;;) {
    try {
      await ensureServer();
      const events = await fetch(`${ origin }${ canvasApi(name, 'events?wait') }`);

      // a line for each change, and one at the start
      for await (const _line of events.body ?? []) {
        await check();
        said = '';
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== said) console.error(`vellum: trying again — ${ message }`);
      said = message;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, HOLD_MS);
    });
  }
};
/** how soon a server that went away is looked for again */
const HOLD_MS = 2000;

interface Asking {
  call: <T>(path: string, body?: object) => Promise<T>;
  name: string;
}
