import { basename } from 'node:path';

import { InputError } from '../server/store/index.ts';
import {
  askPath,
  CANVAS,
  commentPath,
  commentsPath,
  NUMBER,
} from '../wire/index.ts';
import type { Announced } from '../wire/index.ts';
import { post, readFromServer } from './client.ts';
import { origin } from './ensure-server.ts';
import { describePinless } from './words.ts';

/** checks the round, announces it, and prints the one line with its link, for the chat with dima */
export const round = async (jobDir: string) => {
  if (basename(jobDir) === CANVAS)
    throw new InputError(
      `a job cannot be named ${ CANVAS }: its links are the drawings'. rename the folder`,
    );
  // read first: a broken file fails here, before anything is stamped
  const job = await readFromServer(jobDir);
  const cleared = job.asks.filter((ask) => ask.state === 'cleared');
  // beside that line: an id given to another question under a cleared round would hide here
  if (cleared.length > 0)
    console.error(
      `vellum: ${ cleared.length } ${ cleared.length === 1 ? 'ask reads' : 'asks read' } «cleared», dima does not see them as open: ${ cleared.map((ask) => ask.id).join(', ') }`,
    );

  for (const line of describePinless(job, true))
    console.error(`vellum: ${ line }`);

  // a moved ask is locked until it is re-pinned, so it is not one to announce
  const open = job.asks.filter((ask) => ask.state === 'open' && !ask.isMoved);
  const [ first ] = open;
  // a server from before this says nothing of links
  const hasNews = job.comments?.some(({ isUnlinked }) => isUnlinked) === true;
  if (!first && !hasNews)
    throw new InputError(
      `nothing open in round ${ job.round } and no comment of yours waits for dima, so there is nothing to announce`,
    );
  // a server from before the numbers says nothing of them
  const {
    comments = [],
    failed = [],
    found = [],
    isAgain = false,
    written = [],
  } = await post<Partial<Announced>>(jobDir, 'round');
  if (written.length > 0)
    console.error(
      `vellum: hidden numbers written into ${ written.length > 4 ? `${ written.length } boards` : written.join(', ') }; read a board again before you edit it, and leave every ${ NUMBER } as it is`,
    );

  for (const { board, why } of failed)
    console.error(`vellum: no hidden numbers in ${ board }: ${ why }`);

  for (const { board, path } of found)
    console.error(
      `vellum: a save of ${ board } came in while its numbers were written, and is not in the board: read ${ path }`,
    );
  const asks = isAgain ? 0 : open.length;
  const [ comment ] = comments;
  const ofComments =
    comments.length === 1 && comment !== undefined
      ? commentPath(job.name, comment)
      : commentsPath(job.name);
  const counts = [
    ...(asks > 0 ? [ `${ asks } ${ asks === 1 ? 'ask' : 'asks' }` ] : []),
    ...(comments.length > 0
      ? [ `${ comments.length } ${ comments.length === 1 ? 'comment' : 'comments' }` ]
      : []),
  ];
  console.log(
    `${ job.name } · round ${ job.round }: ${ counts.join(', ') } → ${ origin }${ asks > 0 && first ? askPath(job.name, first.id) : ofComments }`,
  );
};
