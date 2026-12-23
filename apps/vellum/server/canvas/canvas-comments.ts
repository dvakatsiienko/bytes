import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { isArrow, kindOf, sayPlace, spokenPlace } from '../../wire/index.ts';
import type {
  Address,
  CanvasComments,
  CanvasHandovers,
  CanvasSpot,
  CanvasWrite,
  CommentsRead,
  CommentView,
  CommentWrite,
  Written,
} from '../../wire/index.ts';
import {
  claimComments,
  DIMA,
  doneBy,
  handoversOf,
  markPrinted,
  readComments,
  readHandover,
  readLog,
  sendComments,
  unsentOf,
  viewOf,
  writeComments,
} from '../comments/index.ts';
import type { Comment } from '../comments/index.ts';
import { InputError } from '../errors.ts';
import { createTurns } from '../turns.ts';
import type { Canvas } from './canvas-file.ts';

/**
 * What is said on a canvas: on a part, an arrow, or an empty spot of a section or of the canvas. The words lie beside
 * its edits, never in the repo. Each is there for any agent the moment dima leaves it; his «send» only wakes the one that waits.
 */
export const openCanvasComments = (
  path: string,
  drawnNow: () => Promise<Drawn>,
) => {
  const inTurn = createTurns();
  const asAgent = async <Read extends { comments: readonly Comment[] }>(
    author: string,
    read: () => Promise<Read>,
  ) => {
    if (author === DIMA)
      throw new InputError("that is an agent's call: say which agent you are");
    const found = await inTurn(read);

    return {
      ...found,
      comments: withPlaces(found.comments, await drawnNow()),
    };
  };

  return {
    claim: (author: string): Promise<CommentsRead> =>
      asAgent(author, () => claimComments(path, author)),
    /** the handovers an agent's `wait` has not printed: with none named as known, the ones that no `wait` did */
    handovers: async (
      author: string,
      known: readonly string[] | undefined,
    ): Promise<CanvasHandovers> => {
      const { messages } = await readLog(path);
      const { all, fresh } = handoversOf(messages, known);
      const handovers: CanvasHandovers[ 'fresh' ] = [];

      for (const handover of fresh) {
        const { comments, done } = await asAgent(author, () =>
          readHandover(path, author, handover),
        );
        const isOther = ({ by }: { by: string }) =>
          by !== author && by !== DIMA;
        handovers.push({
          answered: doneBy(done, 'open').filter(isOther),
          comments,
          handover,
          resolved: doneBy(done, 'resolved').filter(isOther),
        });
      }

      return { all, fresh: handovers };
    },
    printed: (author: string, handover: string) =>
      inTurn(() => markPrinted(path, author, handover)),
    read: (
      author: string,
      numbers?: readonly number[],
    ): Promise<CommentsRead> =>
      asAgent(author, async () => ({
        ...(await readComments(path, author, numbers)),
        lapsed: [],
      })),
    /** wakes the agent that waits, with all he said since the last one; the same press again sends nothing */
    send: (handover: string) =>
      inTurn(async () => {
        const { comments, messages } = await readLog(path);
        const isSent = messages.some(
          (line) => line.kind === 'sent' && line.handover === handover,
        );
        if (!isSent && unsentOf(comments).length > 0)
          await sendComments(path, handover);
      }),
    view: async (now: Drawn): Promise<CanvasComments> => {
      const { broken, comments } = await inTurn(() => readLog(path));

      return {
        brokenComments: [ ...broken ],
        comments:       withPlaces(
          [ ...comments.values() ].filter(({ state }) => state !== 'taken back'),
          now,
        ),
        unsent: unsentOf(comments).length,
      };
    },
    write: (
      author: string,
      writes: readonly CanvasWrite[],
    ): Promise<Written[]> =>
      inTurn(async () => {
        const { messages } = await readLog(path);
        // one that landed keeps its address: its part may be gone since
        const landed = new Map(
          messages.flatMap((line) =>
            line.kind === 'open' ? [ [ line.id, line ] as const ] : [],
          ),
        );
        const { drawn: canvas = new Map() } = await drawnNow();
        const addressed = writes.map((write): CommentWrite => {
          if (write.kind !== 'open') return write;
          const known = landed.get(write.id);
          if (known)
            return { ...write, address: known.address, board: known.board };
          const address = addressOn(canvas, write.spot);
          if (!address)
            throw new InputError(
              // dima sees no ids
              author === DIMA
                ? 'what you meant is gone from the drawing'
                : `there is no ${ anchorOf(write.spot) } here`,
            );

          return { ...write, address, board: sayPlace(write.spot) };
        });
        await mkdir(dirname(path), { recursive: true });

        return writeComments(path, author, addressed);
      }),
  };
};

/** whether it still has its place is worked out at each read and written nowhere, so a part that comes back has its comments back */
const withPlaces = (
  comments: readonly Comment[],
  { drawn: canvas = new Map(), since }: Drawn,
): CommentView[] => {
  const now = Date.now();

  return comments.map((comment) => {
    const view = viewOf(comment, now);
    // an empty spot of the canvas has no id to lose, so it goes with the drawing it was said on
    const isOfOld =
      since !== undefined &&
      comment.spot !== undefined &&
      anchorOf(comment.spot) === undefined &&
      (comment.words[ 0 ]?.at ?? '') < since;
    // the words the part has now
    const address =
      comment.spot && !isOfOld ? addressOn(canvas, comment.spot) : undefined;

    return address
      ? { ...view, address, place: { is: 'here' } }
      : {
          ...view,
          place: {
            is:  'moved',
            why: isOfOld
              ? 'its drawing is gone'
              : comment.spot && 'part' in comment.spot
                ? 'its part is gone'
                : 'its section is gone',
          },
        };
  });
};

interface Drawn {
  drawn?: Canvas | undefined;
  /** when it was made, under a name that had a drawing before */
  since?: string | undefined;
}

/** the part a comment holds to; none is the canvas itself */
const anchorOf = (spot: CanvasSpot) => ('part' in spot ? spot.part : spot.in);

/** what it is on, in words; none when that is not there */
const addressOn = (canvas: Canvas, spot: CanvasSpot): Address | undefined => {
  const id = anchorOf(spot);
  const part = id === undefined ? undefined : canvas.get(id);
  if (id !== undefined && !part) return undefined;
  const words = part?.text ?? '';
  const named = part
    ? isArrow(part)
      ? `arrow from ${ part.from } to ${ part.to }${ words && `: ${ words }` }`
      : `${ kindOf(id ?? '') }${ words && `: ${ words }` }`
    : 'the canvas';

  return {
    ...NO_ELEMENT,
    name:   'part' in spot ? named : `an empty spot of ${ named }`,
    spoken: spokenPlace(canvas, spot),
    text:   words,
  };
};
/** a board's element has these signs to be found by, and a part has its id */
const NO_ELEMENT = {
  alike:   0,
  around:  '',
  beside:  { tag: '', words: '' },
  isAlone: true,
  kind:    '',
  label:   '',
  path:    { id: '', name: '', tags: '', words: '' },
  place:   0,
  rival:   0,
  shared:  0,
  steps:   '',
  twins:   0,
} as const;
