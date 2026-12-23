import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { kindOfPicture, pictureName } from '../../wire/index.ts';
import type { CommentView } from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { createTurns } from '../turns.ts';
import { writeWhole } from '../write-whole.ts';

/**
 * The pictures dima added to his words: a file each, in one folder beside the
 * comments. A picture is there, whole, before a word names it, and stays.
 */
export const openCommentPictures = (
  /** the folder's own rule for links, asked right before each open */
  pathOf: (name: string) => string,
) => ({
  has:     (name: string) => existsSync(pathOf(name)),
  /** an agent opens a picture by its path, the page by its name */
  inPaths: (comments: readonly CommentView[]): CommentView[] =>
    comments.map((comment) => ({
      ...comment,
      words: comment.words.map((word) => ({
        ...word,
        ...(word.pictures ? { pictures: word.pictures.map(pathOf) } : {}),
      })),
    })),
  /** as its bytes say; undefined for one that is not there, or that somebody made something else since */
  read: async (name: string) => {
    if (!pictureName.safeParse(name).success) return undefined;
    const bytes = await readFile(pathOf(name)).catch(goneOrThrow);
    const kind = bytes && kindOfPicture(bytes);

    return bytes && kind ? { bytes, kind } : undefined;
  },
  /** the same one again changes nothing: its answer was lost the first time */
  save: (name: string, bytes: Buffer) =>
    inTurn(async () => {
      if (!pictureName.safeParse(name).success)
        throw new InputError(`${ name } is no name of a picture`);
      const kind = kindOfPicture(bytes);
      if (!kind || !name.endsWith(`.${ kind }`))
        throw new InputError(`${ name } is no such picture`);
      const before = await readFile(pathOf(name)).catch(goneOrThrow);
      if (before) {
        if (before.equals(bytes)) return;
        throw new InputError(`${ name } is another picture already`);
      }
      await mkdir(dirname(pathOf(name)), { recursive: true });
      await writeWhole(pathOf(name), bytes);
    }),
});

/** two tabs may send the same one at once, and both would write under its one second name */
const inTurn = createTurns();

/** one name for the folder, in a job's replies and among a canvas's own files */
export const commentPictureIn = (dir: string, name: string) =>
  join(dir, 'pictures', name);

const goneOrThrow = (error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error;

  return undefined;
};

export type CommentPictures = ReturnType<typeof openCommentPictures>;
