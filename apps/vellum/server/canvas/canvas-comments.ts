import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import {
  DIMA,
  isArrow,
  kindOf,
  sayPlace,
  spokenPlace,
  spotMoved,
  viewOf,
} from '../../wire/index.ts';
import type {
  Address,
  Canvas,
  CanvasArrival,
  CanvasComments,
  CanvasHandovers,
  CanvasPart,
  CanvasSpot,
  CanvasWrite,
  Comment,
  CommentLine,
  CommentsRead,
  CommentView,
  CommentWrite,
  Written,
} from '../../wire/index.ts';
import {
  arrivalOf,
  claimComments,
  commentPictureIn,
  doneBy,
  handoversOf,
  markPrinted,
  openCommentPictures,
  readComments,
  readHandover,
  readLog,
  sendComments,
  unsentOf,
  writeComments,
} from '../comments/index.ts';
import { InputError } from '../errors.ts';
import { createTurns } from '../turns.ts';
import type { Between, Drawn as HisDrawing } from './drawn-by-him.ts';
import type { Corners } from './touched.ts';

/**
 * What is said on a canvas: on a part, an arrow, or an empty spot of a section or of the canvas. The words lie beside
 * its edits, never in the repo. Each is there for any agent the moment dima leaves it; his «send» only wakes the one that waits.
 */
export const openCanvasComments = (
  path: string,
  drawnNow: () => Promise<Drawn & { newest: number }>,
  /** a part that is gone, as it was last known; none when that number was never given */
  onceThere: (id: string) => Promise<CanvasPart | undefined>,
  /** what dima drew after one edit of his, up to another */
  drawnByHim: (between: Between) => Promise<HisDrawing>,
) => {
  const inTurn = createTurns();
  const pictures = openCommentPictures((name) =>
    commentPictureIn(dirname(path), name),
  );
  const asAgent = async <Read extends { comments: readonly Comment[] }>(
    author: string,
    read: () => Promise<Read>,
  ): Promise<Omit<Read, 'comments'> & { comments: CommentView[] }> => {
    if (author === DIMA)
      throw new InputError("that is an agent's call: say which agent you are");
    const found = await inTurn(read);

    return {
      ...found,
      comments: pictures.inPaths(withPlaces(found.comments, await drawnNow())),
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
      const told = new Set<number>();
      const named = new Set<number>();
      const toldParts = new Set<string>();

      // the newest first: a comment two of them took is told once, where his last word is
      for (const handover of fresh.toReversed()) {
        const { comments, done } = await asAgent(author, () =>
          readHandover(path, author, handover),
        );
        const isOther = ({ by }: { by: string }) =>
          by !== author && by !== DIMA;
        const others = done.filter(
          ({ number }) => !told.has(number) && !named.has(number),
        );
        const sent = messages.find(
          (line) => line.kind === 'sent' && line.handover === handover,
        );
        const drawn =
          sent?.kind === 'sent' && sent.drawn
            ? await drawnByHim(sent.drawn)
            : undefined;
        handovers.unshift({
          answered: doneBy(others, 'open').filter(isOther),
          comments: comments.filter(({ number }) => !told.has(number)),
          drawn:    (drawn?.lines ?? []).flatMap(({ id, says }) =>
            toldParts.has(id) ? [] : [ says ],
          ),
          handover,
          resolved: doneBy(others, 'resolved').filter(isOther),
        });

        for (const { id } of drawn?.lines ?? []) toldParts.add(id);

        // one that is only named as done here was not shown: an older one still brings its words
        for (const { number } of comments) told.add(number);

        for (const { number } of done) named.add(number);
      }

      return { all, fresh: handovers };
    },
    pictures,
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
        if (isSent) return;
        const { from, parts, to } = await drawnByHim({
          from: toldEdits(messages),
        });
        if (parts > 0 || unsentOf(comments).length > 0) {
          await mkdir(dirname(path), { recursive: true });
          await sendComments(
            path,
            handover,
            parts > 0 && to !== undefined ? { from, to } : undefined,
          );
        }
      }),
    view: async (now: Drawn): Promise<CanvasComments> => {
      const { broken, comments, messages } = await inTurn(() => readLog(path));
      const last = messages.findLast((line) => line.kind === 'sent');
      const { parts } = await drawnByHim({ from: toldEdits(messages) });

      return {
        arrival: withDrawn(
          arrivalOf([ ...comments.values() ], last?.at),
          parts,
          messages,
        ),
        brokenComments: [ ...broken ],
        comments:       withPlaces(
          [ ...comments.values() ].filter(({ state }) => state !== 'taken back'),
          now,
        ),
        unsent:      unsentOf(comments).length,
        unsentDrawn: parts,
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
        const {
          corners,
          drawing,
          drawn: canvas = new Map(),
          newest,
        } = await drawnNow();
        /** with what went while he typed: his words are kept, and the list says that it is gone. An agent is told instead */
        const known = new Map(canvas);
        const lookUp = async (id: string | undefined) => {
          if (id === undefined || known.has(id)) return;
          const once = await onceThere(id);
          if (!once) return;
          known.set(id, once);
          // its words name its ends, and they may have gone together
          if (isArrow(once)) {
            await lookUp(once.from);
            await lookUp(once.to);
          }
        };
        /** in the order of the writes: one to put down, or why not */
        const asked: (CommentWrite | string)[] = [];

        for (const write of writes) {
          if (write.kind !== 'open') {
            asked.push(write);
            continue;
          }
          const before = landed.get(write.id);
          if (before) {
            const { address, board } = before;
            asked.push({ ...write, address, board });
            continue;
          }
          const { spot } = write;
          const id = anchorOf(spot);
          if (author === DIMA) await lookUp(id);
          const address = addressOn(known, spot);
          if (!address)
            asked.push(
              // dima sees no ids
              author === DIMA
                ? 'what you meant is gone from the drawing'
                : `there is no ${ id } here`,
            );
          else if (write.drawing !== undefined && write.drawing > newest)
            asked.push('there never was such a drawing');
          else
            asked.push({
              ...write,
              address:
                'part' in spot && write.said !== undefined
                  ? { ...address, text: write.said }
                  : address,
              board:   sayPlace(spot),
              drawing: write.drawing ?? drawing,
              spot:    spotFrom(spot, corners, -1),
            });
        }
        await mkdir(dirname(path), { recursive: true });
        const written = await writeComments(
          path,
          author,
          asked.filter((one) => typeof one !== 'string'),
          pictures.has,
        );

        return writes.flatMap(({ id }, index): Written[] => {
          const why = asked[ index ];
          const one = typeof why === 'string' ? { id, why } : written.shift();

          return one ? [ one ] : [];
        });
      }),
  };
};

/** the last edit of his that each call told of */
const toldEdits = (messages: readonly CommentLine[]) =>
  messages.flatMap((line) =>
    line.kind === 'sent' && line.drawn ? [ line.drawn.to ] : [],
  );

/** a drawing has no word of its own that it was read, but for the `wait` that printed it */
const withDrawn = (
  arrival: CanvasArrival | undefined,
  parts: number,
  messages: readonly CommentLine[],
): CanvasArrival | undefined => {
  if (arrival?.is === 'new' || parts > 0)
    return {
      comments: arrival?.is === 'new' ? arrival.comments : 0,
      ...(parts > 0 && { drawn: parts }),
      is:       'new',
    };
  const last = messages.findLast((line) => line.kind === 'sent');
  if (last?.kind !== 'sent' || !last.drawn) return arrival;
  const read = messages.find(
    (line) => line.kind === 'printed' && line.handover === last.handover,
  );
  if (!read) return { at: last.at, is: 'called' };

  return arrival?.is === 'called' ? arrival : { at: read.at, is: 'read' };
};

/** whether it still has its place is worked out at each read and written nowhere, so a part that comes back has its comments back */
const withPlaces = (
  comments: readonly Comment[],
  { corners, drawing, drawn: canvas = new Map() }: Drawn,
): CommentView[] => {
  const now = Date.now();

  return comments.map((comment) => {
    const view = {
      ...viewOf(comment, now),
      spot: comment.spot && spotFrom(comment.spot, corners, 1),
    };
    // an empty spot of the canvas has no id to lose, so it goes with the drawing it was said on
    const isOfOld =
      comment.spot !== undefined &&
      anchorOf(comment.spot) === undefined &&
      comment.drawing !== drawing;
    // the words the part has now
    const address =
      comment.spot && !isOfOld ? addressOn(canvas, comment.spot) : undefined;

    return address
      ? {
          ...view,
          address,
          place: { is: 'here' },
          saidThen:
            view.spot &&
            'part' in view.spot &&
            comment.address.text !== address.text
              ? comment.address.text
              : undefined,
        }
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

/**
 * An empty spot of a section stands still while the section's corner goes away from it. The log has it as from the corner
 * the section had before any resize, so whatever drawing git brings back, it is where it was in that one.
 */
const spotFrom = (
  spot: CanvasSpot,
  corners: Corners,
  way: -1 | 1,
): CanvasSpot => {
  const by = 'at' in spot && spot.in && corners.get(spot.in);

  return by ? spotMoved(spot, [ way * by[ 0 ], way * by[ 1 ] ]) : spot;
};

interface Drawn {
  corners: Corners;
  /** which of the drawings that had this name it is, from 0 */
  drawing: number;
  drawn?:  Canvas | undefined;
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
