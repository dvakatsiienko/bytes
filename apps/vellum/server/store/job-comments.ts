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
import { inJobs } from '../inside.ts';
import { addressOfPin, findInFile } from '../numbers/index.ts';
import { readAsks } from './asks-file.ts';
import { inTurn } from './in-turn.ts';
import { repliesDir } from './log-file.ts';
import { readCanvas, readScreen, screensDirOf } from './screens.ts';

/** a job's comments: one file beside its rounds, since an open comment outlives a round and no clear takes it */
const commentsPath = (jobDir: string) =>
  inJobs(jobDir, join(jobDir, repliesDir, 'comments.jsonl'));

export const jobPictures = (jobDir: string) =>
  openCommentPictures((name) =>
    inJobs(jobDir, commentPictureIn(join(jobDir, repliesDir), name)),
  );

/** what dima or an agent says in one call; a comment can only be opened on a screen of this job */
export const writeJobComments = (
  jobDir: string,
  author: string,
  writes: readonly AskedWrite[],
): Promise<Written[]> =>
  inTurn(async () => {
    const { messages } = await readLog(commentsPath(jobDir));
    const landed = landedIn(messages);
    const opened = writes.flatMap((write) =>
      'screen' in write && !landed.has(write.id) ? [ write.screen ] : [],
    );
    if (opened.length > 0) {
      const { boards: screens } = await readCanvas(
        jobDir,
        await screensOf(jobDir),
      );
      const stranger = opened.find((screen) => !Object.hasOwn(screens, screen));
      if (stranger !== undefined)
        throw new InputError(`this job has no screen ${ stranger }`);
    }

    return writeComments(
      commentsPath(jobDir),
      author,
      await Promise.all(
        writes.map((write) =>
          withAddress(jobDir, write, landed.get(write.id)?.address),
        ),
      ),
      jobPictures(jobDir).has,
    );
  });

const withAddress = async (
  jobDir: string,
  write: AskedWrite,
  landed: Address | undefined,
): Promise<CommentWrite> => {
  if (write.kind !== 'open at pin') return write;
  const { ask, screen, id, pin, text } = write;
  if (landed) return { address: landed, ask, screen, id, kind: 'open', text };
  const html = await readScreen(
    jobDir,
    join(await screensOf(jobDir), screen),
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    throw new InputError(`${ screen } has no file right now`);
  });
  const address = addressOfPin(html, pin);
  if (!address) throw new InputError(`there is nothing on ${ screen }`);

  return { address, ask, screen, id, kind: 'open', text };
};

/** what an agent takes and reads of them */
export const jobCommentsToAgents = (jobDir: string) =>
  openToAgents({
    inTurn,
    pathOf:     () => commentsPath(jobDir),
    pictures:   jobPictures(jobDir),
    withPlaces: async (comments) => {
      const dir = await screensOf(jobDir);
      const files = [ ...new Set(comments.map(({ screen }) => screen)) ];
      const screens = await Promise.all(
        files.map(async (file) => {
          const html = await readScreen(jobDir, join(dir, file)).catch(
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
  jobDir: string,
  handover: string,
  isAgain = false,
): Promise<HandedOver> => {
  const { comments, done } = await jobCommentsToAgents(jobDir).handover(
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
export const sendJobComments = (jobDir: string, handover: string) =>
  sendComments(commentsPath(jobDir), handover);

/** inside the turn of the round that is announced */
export const linkJobComments = (jobDir: string) =>
  linkComments(commentsPath(jobDir));

export const countUnsentComments = async (jobDir: string) =>
  unsentOf((await readLog(commentsPath(jobDir))).comments).length;

/** the comments as the page shows them; one dima took back is not there any more */
export const commentViews = async (
  jobDir: string,
  screens: ReadonlyMap<string, string | undefined>,
) => {
  const { broken, comments } = await readLog(commentsPath(jobDir));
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

const screensOf = async (jobDir: string) =>
  screensDirOf(jobDir, await readAsks(jobDir));
