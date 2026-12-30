import { basename } from 'node:path';

import { InputError } from '../server/store/index.ts';
import {
  BLUEPRINT,
  commentPath,
  commentsPath,
  decisionNameOf,
  decisionPath,
  NUMBER,
  OLD_VERB,
} from '../wire/index.ts';
import type { Announced } from '../wire/index.ts';
import { post, readFromServer } from './client.ts';
import { origin } from './ensure-server.ts';
import { describeLeftFile, describePinless } from './words.ts';

/** checks the round, announces it, and prints the one line with its link, for the chat with dima */
export const round = async (designDir: string) => {
  if ([ BLUEPRINT, OLD_VERB ].includes(basename(designDir)))
    throw new InputError(
      `a design cannot be named ${ basename(designDir) }: its links are the drawings'. rename the folder`,
    );
  // read first: a broken file fails here, before anything is stamped
  const design = await readFromServer(designDir);
  const cleared = design.decisions.filter(
    (decision) => decision.state === 'cleared',
  );
  // beside that line: an id given to another question under a cleared round would hide here
  if (cleared.length > 0)
    console.error(
      `vellum: ${ cleared.length } ${ cleared.length === 1 ? 'decision reads' : 'decisions read' } «cleared», dima does not see them as open: ${ cleared.map(({ id }) => decisionNameOf(id)).join(', ') }`,
    );

  for (const line of [
    ...describeLeftFile(design),
    ...describePinless(design, true),
  ])
    console.error(`vellum: ${ line }`);

  // a moved decision is locked until it is re-pinned, so it is not one to announce
  const open = design.decisions.filter(
    (decision) => decision.state === 'open' && !decision.isMoved,
  );
  const [ first ] = open;
  // a server from before this says nothing of links
  const hasNews =
    design.comments?.some(({ isUnlinked }) => isUnlinked) === true;
  if (!first && !hasNews)
    throw new InputError(
      `nothing open in round ${ design.round } and no comment of yours waits for dima, so there is nothing to announce`,
    );
  // a server from before the numbers says nothing of them
  const {
    comments = [],
    failed = [],
    isAgain = false,
    written = [],
  } = await post<Partial<Announced>>(designDir, 'round');
  if (written.length > 0)
    console.error(
      `vellum: hidden numbers written into ${ written.length > 4 ? `${ written.length } screens` : written.join(', ') }; read a screen again before you edit it, and leave every ${ NUMBER } as it is`,
    );

  for (const { screen, why } of failed)
    console.error(`vellum: no hidden numbers in ${ screen }: ${ why }`);
  const decisions = isAgain ? 0 : open.length;
  const [ comment ] = comments;
  const ofComments =
    comments.length === 1 && comment !== undefined
      ? commentPath(design.name, comment)
      : commentsPath(design.name);
  const counts = [
    ...(decisions > 0
      ? [ `${ decisions } ${ decisions === 1 ? 'decision' : 'decisions' }` ]
      : []),
    ...(comments.length > 0
      ? [ `${ comments.length } ${ comments.length === 1 ? 'comment' : 'comments' }` ]
      : []),
  ];
  console.log(
    `${ design.name } · round ${ design.round }: ${ counts.join(', ') } → ${ origin }${ decisions > 0 && first ? decisionPath(design.name, first.id) : ofComments }`,
  );
};
