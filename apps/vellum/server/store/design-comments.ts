import { join } from 'node:path';

import type {
  Address,
  AskedWrite,
  Comment,
  CommentView,
  CommentWrite,
  HandedOver,
  Part,
  Written,
} from '../../wire/index.ts';
import {
  addressOf,
  DESIGNER,
  DIMA,
  hasWords,
  partsIn,
  signsOf,
  viewOf,
} from '../../wire/index.ts';
import {
  commentPictureIn,
  doneBy,
  landedIn,
  linkComments,
  openCommentPictures,
  openToAgents,
  readLog,
  sendComments,
  unsentOf,
  writeComments,
} from '../comments/index.ts';
import { InputError } from '../errors.ts';
import { inDesigns } from '../inside.ts';
import { addressOfPin, findInFile } from '../numbers/index.ts';
import { readDecisions } from './decisions-file.ts';
import { inTurn } from './in-turn.ts';
import { repliesDir } from './log-file.ts';
import { readCanvas, readScreen, screensDirOf } from './screens.ts';

/** a design's comments: one file beside its rounds, since an open comment outlives a round and no clear takes it */
const commentsPath = (designDir: string) =>
  inDesigns(designDir, join(designDir, repliesDir, 'comments.jsonl'));

export const designPictures = (designDir: string) =>
  openCommentPictures((name) =>
    inDesigns(designDir, commentPictureIn(join(designDir, repliesDir), name)),
  );

/** what dima or an agent says in one call; a comment can only be opened on a screen of this design */
export const writeDesignComments = (
  designDir: string,
  author: string,
  writes: readonly AskedWrite[],
): Promise<Written[]> =>
  inTurn(async () => {
    const { messages } = await readLog(commentsPath(designDir));
    const landed = landedIn(messages);
    const opened = writes.flatMap((write) =>
      'screen' in write && !landed.has(write.id) ? [ write.screen ] : [],
    );
    if (opened.length > 0) {
      const { boards: screens } = await readCanvas(
        designDir,
        await screensOf(designDir),
      );
      const stranger = opened.find((screen) => !Object.hasOwn(screens, screen));
      if (stranger !== undefined)
        throw new InputError(`this design has no screen ${ stranger }`);
    }

    return writeComments(
      commentsPath(designDir),
      author,
      await Promise.all(
        writes.map((write) =>
          withAddress(designDir, write, landed.get(write.id)?.address),
        ),
      ),
      designPictures(designDir).has,
    );
  });

const withAddress = async (
  designDir: string,
  write: AskedWrite,
  landed: Address | undefined,
): Promise<CommentWrite> => {
  if (write.kind !== 'open at pin') return write;
  const { decision, screen, id, pin, text } = write;
  if (landed)
    return { address: landed, decision, screen, id, kind: 'open', text };
  const html = await readScreen(
    designDir,
    join(await screensOf(designDir), screen),
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    throw new InputError(`${ screen } has no file right now`);
  });
  const address = addressOfPin(html, pin);
  if (!address) throw new InputError(`there is nothing on ${ screen }`);

  return { address, decision, screen, id, kind: 'open', text };
};

/** what an agent takes and reads of them */
export const designCommentsToAgents = (designDir: string) =>
  openToAgents({
    inTurn,
    pathOf:     () => commentsPath(designDir),
    pictures:   designPictures(designDir),
    withPlaces: async (comments) => {
      const dir = await screensOf(designDir);
      const files = [ ...new Set(comments.map(({ screen }) => screen)) ];
      const screens = await Promise.all(
        files.map(async (file) => {
          const html = await readScreen(designDir, join(dir, file)).catch(
            () => undefined,
          );

          return [ file, html ] as const;
        }),
      );

      return withPlaces(comments, new Map(screens));
    },
  });

/** the comments a handover took, for the `wait` that prints it, and read with that */
export const readHandedOver = async (
  designDir: string,
  handover: string,
  isAgain = false,
): Promise<HandedOver> => {
  const { comments, done } = await designCommentsToAgents(designDir).handover(
    DESIGNER,
    handover,
    isAgain,
  );

  return {
    answered: doneBy(done, 'open').filter(({ by }) => by !== DIMA),
    comments,
    resolved: doneBy(done, 'resolved'),
  };
};

/** inside the turn of the handover itself */
export const sendDesignComments = (designDir: string, handover: string) =>
  sendComments(commentsPath(designDir), handover);

/** inside the turn of the round that is announced */
export const linkDesignComments = (designDir: string) =>
  linkComments(commentsPath(designDir));

export const countUnsentComments = async (designDir: string) =>
  unsentOf((await readLog(commentsPath(designDir))).comments).length;

/** his last word on it is one the designer has not read; one he took back before that, or an agent resolved, asks for nothing */
const isUnread = ({ behind, readers, state, words }: Comment) =>
  behind.includes(DESIGNER) ||
  (!readers.includes(DESIGNER) &&
    (state === 'open' || (state === 'resolved' && words.at(-1)?.by === DIMA)));

/** that handover brought a comment the designer has not read, or tells what another agent said to one: only a `wait` prints that */
export const hasUnreadComments = async (
  designDir: string,
  handover: string,
) => {
  const { comments, messages } = await readLog(commentsPath(designDir));

  return messages.some(
    (line) =>
      line.kind === 'sent' &&
      line.handover === handover &&
      (line.comments.some((number) => {
        const comment = comments.get(number);

        return comment !== undefined && isUnread(comment);
      }) ||
        line.done.some((number) => {
          const comment = comments.get(number);

          // he spoke after it, and that goes with a call of its own
          return (
            comment !== undefined &&
            comment.state !== 'taken back' &&
            comment.words.at(-1)?.by !== DIMA
          );
        })),
  );
};

/** the comments as the page shows them; one dima took back is not there any more */
export const commentViews = async (
  designDir: string,
  screens: ReadonlyMap<string, string | undefined>,
) => {
  const { broken, comments } = await readLog(commentsPath(designDir));
  const views = withPlaces(
    [ ...comments.values() ].filter(({ state }) => state !== 'taken back'),
    screens,
  );

  return { broken, comments: views, unsent: unsentOf(comments).length };
};

/** «moved» is worked out at every read and written nowhere, so an element that comes back has its comment back */
const withPlaces = (
  comments: readonly Comment[],
  screens: ReadonlyMap<string, string | undefined>,
): CommentView[] => {
  const now = Date.now();
  const finders = new Map<string, ReturnType<typeof findInFile>>();

  return comments.map((comment) => {
    const { address, screen } = comment;
    const html = screens.get(screen);
    if (html === undefined)
      return {
        ...viewOf(comment, now),
        place: { is: 'moved', why: 'its screen is gone' },
      };
    const find = finders.get(screen) ?? findInFile(html);
    finders.set(screen, find);

    const found = find(address);
    const view = { ...viewOf(comment, now), place: placeOf(found) };
    if (!('element' in found)) return view;
    const { label } = signsOf(found.element);
    // a picture or a sign has a label for its words
    const isRelabelled =
      address.label !== '' &&
      label !== address.label &&
      // its words tell it with no label too
      (label !== '' || !hasWords(found.element)) &&
      !label.includes('{{');
    if (!saysAnother(found.element, address))
      return isRelabelled
        ? { ...view, saidThen: address.label, saysNow: label }
        : view;
    const today = addressOf(found.element);
    const saidThen = address.spoken ?? address.text;
    const saysNow = today.spoken ?? today.text;

    // it may have other gaps between its parts alone
    return saidThen === saysNow ? view : { ...view, saidThen, saysNow };
  });
};

/** a template's words are drawn later, so the file can't tell what such an element says today */
const saysAnother = (element: Part, address: Address) => {
  const { text } = signsOf(element);

  return (
    text !== address.text &&
    !text.includes('{{') &&
    !partsIn(element).some(({ tag }) => /^(?:sc|dc|x)-/u.test(tag))
  );
};

const placeOf = (
  found: ReturnType<ReturnType<typeof findInFile>>,
): CommentView[ 'place' ] => {
  if ('moved' in found) return { is: 'moved', why: found.moved };

  return { is: 'element' in found ? 'here' : 'unsure' };
};

const screensOf = async (designDir: string) =>
  screensDirOf(designDir, await readDecisions(designDir));
