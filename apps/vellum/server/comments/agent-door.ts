import { DIMA } from '../../wire/index.ts';
import type { Comment, CommentsRead, CommentView } from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import type { createTurns } from '../turns.ts';
import { claimComments, readComments, readHandover } from './comment-file.ts';
import type { CommentPictures } from './comment-pictures.ts';

/** what an agent takes and reads of one file of comments, on a design and on a blueprint alike */
export const openToAgents = ({
  inTurn,
  pathOf,
  pictures,
  withPlaces,
}: Door) => {
  const asAgent = async <Read extends { comments: readonly Comment[] }>(
    author: string,
    read: () => Promise<Read>,
  ): Promise<Omit<Read, 'comments'> & { comments: CommentView[] }> => {
    if (author === DIMA)
      throw new InputError("that is an agent's call: say which agent you are");
    const found = await inTurn(read);

    return {
      ...found,
      comments: pictures.inPaths(await withPlaces(found.comments)),
    };
  };

  return {
    claim: (author: string): Promise<CommentsRead> =>
      asAgent(author, () => claimComments(pathOf(), author)),
    /** in its turn, since the line of a round or a call wakes a `wait` before the comments' line is down */
    handover: (author: string, handover: string, isAgain = false) =>
      asAgent(author, () => readHandover(pathOf(), author, handover, isAgain)),
    read: (
      author: string,
      numbers?: readonly number[],
    ): Promise<CommentsRead> =>
      asAgent(author, async () => ({
        ...(await readComments(pathOf(), author, numbers)),
        lapsed: [],
      })),
  };
};

interface Door {
  inTurn:     ReturnType<typeof createTurns>;
  /** the file's own rule for links, asked right before each open */
  pathOf:     () => string;
  pictures:   Pick<CommentPictures, 'inPaths'>;
  /** where each comment is now: an element of a page, a part of a drawing */
  withPlaces: (
    comments: readonly Comment[],
  ) => CommentView[] | Promise<CommentView[]>;
}
