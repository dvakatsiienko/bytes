/**
 * The comments of one file of lines: what dima and the agents say about an
 * element, both ways. It knows a comment's board and address and nothing of a
 * job; whoever holds the file runs one call at a time.
 */
export {
  claimComments,
  handoversOf,
  linkComments,
  markPrinted,
  readComments,
  readHandover,
  readLog,
  sendComments,
  unsentOf,
  writeComments,
} from './comment-file.ts';
export {
  arrivalOf,
  askerOf,
  DESIGNER,
  DIMA,
  doneBy,
  viewOf,
} from './comment-log.ts';
export { openCommentPictures, commentPictureIn } from './comment-pictures.ts';
export type { CommentPictures } from './comment-pictures.ts';
export type { Comment } from './comment-log.ts';
