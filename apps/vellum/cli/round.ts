import { InputError } from '../server/store/index.ts';
import { askPath, NUMBER } from '../wire/index.ts';
import type { NumberedBoards } from '../wire/index.ts';
import { post, readFromServer } from './client.ts';
import { origin } from './ensure-server.ts';
import { describePinless } from './words.ts';

/** checks the round, announces it, and prints the one push line to send */
export const round = async (jobDir: string) => {
  // read first: a broken file fails here, before anything is stamped
  const job = await readFromServer(jobDir);
  const cleared = job.asks.filter((ask) => ask.state === 'cleared');
  // beside the push line: an id given to another question under a cleared round would hide here
  if (cleared.length > 0)
    console.error(
      `vellum: ${ cleared.length } ${ cleared.length === 1 ? 'ask reads' : 'asks read' } «cleared», dima does not see them as open: ${ cleared.map((ask) => ask.id).join(', ') }`,
    );

  for (const line of describePinless(job, true))
    console.error(`vellum: ${ line }`);

  // a moved ask is locked until it is re-pinned, so it is not one to push
  const open = job.asks.filter((ask) => ask.state === 'open' && !ask.isMoved);
  const [ first ] = open;
  if (!first)
    throw new InputError(
      `nothing open in round ${ job.round }, so there is nothing to push`,
    );
  // a server from before the numbers says nothing of them
  const {
    failed = [],
    found = [],
    written = [],
  } = await post<Partial<NumberedBoards>>(jobDir, 'round');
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
  console.log(
    `${ job.name } · round ${ job.round }: ${ open.length } ${ open.length === 1 ? 'ask' : 'asks' } → ${ origin }${ askPath(job.name, first.id) }`,
  );
};
