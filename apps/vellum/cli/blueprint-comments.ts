import { createHash } from 'node:crypto';

import { InputError } from '../server/errors.ts';
import {
  blueprintApi,
  blueprintHome,
  commentPath,
  commentsPath,
  sayPlace,
  STORE_ID,
} from '../wire/index.ts';
import type {
  BlueprintHandovers,
  BlueprintSpot,
  BlueprintView,
  BlueprintWrite,
  Written,
} from '../wire/index.ts';
import { call, callAnew, follow } from './client.ts';
import {
  describeHandedOver,
  hintOnAsking,
  hintOnTopic,
} from './comment-words.ts';
import { checkAsks, runComments } from './comments.ts';
import type { asksOf, CommentDesk } from './comments.ts';
import { ensureServer, origin } from './ensure-server.ts';
import { hands } from './hands.ts';
import { waitOn } from './wait-core.ts';
import type { WaitSource } from './wait-core.ts';
import { warnBroken } from './words.ts';

/** the comments on a blueprint, for any agent by its own name; the same words and turns as on a design */

export const blueprintComments = (
  name: string,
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
      `${ origin }${ comment === undefined ? commentsPath(blueprintHome(name)) : commentPath(blueprintHome(name), comment) }`,
    open: (who, said, asking) => open(name, desk, who, section, said, asking),
    post: (what, body) => call(blueprintApi(name, what), body),
  };

  return runComments(desk, by, words, asks);
};

const callOf = (name: string) => `bun run vellum blueprint ${ name } comments`;

/** a comment of its own, on a part or on an empty spot */
const open = async (
  name: string,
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
  const spot: BlueprintSpot = at
    ? {
        at: [ Number(at.x), Number(at.y) ],
        ...(section === undefined ? {} : { in: section }),
      }
    : { part: where };
  const { comments } = await call<BlueprintView>(blueprintApi(name));
  // the same words on the same spot again, a call run twice, are the same comment until it is resolved or its place is gone
  const closed = comments.filter(
    ({ screen, place, state, words: [ first ] }) =>
      (state !== 'open' || place.is !== 'here') &&
      first?.by === by &&
      first.text === text &&
      screen === sayPlace(spot),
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
      } satisfies BlueprintWrite,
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
export const waitOnBlueprint = async (name: string, by: string) => {
  const { brokenComments, storeId } = await call<BlueprintView>(
    blueprintApi(name),
  );
  warnBroken(brokenComments);
  console.error(`vellum: waiting until dima calls on ${ name }`);
  await waitOn(sourceOf(name, by, storeId), hands);
};

/** a blueprint tells by its server's stream, a line for each change */
const sourceOf = (
  name: string,
  by: string,
  storeId: string | undefined,
): WaitSource => {
  // once another drawing has the name, this one's `wait` ends
  const meant = storeId === undefined ? {} : { [ STORE_ID ]: storeId };
  let isStart = true;

  return {
    follow: async (look) => {
      await ensureServer();
      await follow(blueprintApi(name, 'events?wait'), look, meant);
    },
    mark: (handover) =>
      callAnew(blueprintApi(name, 'printed'), { by, handover }, meant),
    read: async (printed) => {
      const { all, fresh } = await callAnew<BlueprintHandovers>(
        blueprintApi(name, 'handovers'),
        // nothing yet as it starts: what no `wait` printed is new
        { by, known: isStart ? undefined : [ ...printed ] },
        meant,
      );
      isStart = false;

      return {
        // a later one tells all of it
        again:  `all that is open: ${ callOf(name) } --as ${ by }`,
        // one at a time: the call above brings back only what is still open, so none may be cut for another
        blocks: fresh.slice(0, 1).map(({ handover, ...handed }) => ({
          fresh: [ handover ],
          items: describeHandedOver(handed, callOf(name), by, 'the drawing'),
        })),
        known: all.filter(
          (one) => !fresh.some(({ handover }) => handover === one),
        ),
      };
    },
  };
};
