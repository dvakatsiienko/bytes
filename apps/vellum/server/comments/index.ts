/**
 * The comments of one file of lines: what dima and the agents say about an
 * element, both ways. It knows a comment's screen and address and nothing of a
 * design; whoever holds the file runs one call at a time.
 */
export { openToAgents } from './agent-door.ts';
export {
  handoversOf,
  linkComments,
  markPrinted,
  readLog,
  sendComments,
  unsentOf,
  writeComments,
} from './comment-file.ts';
export { arrivalOf, doneBy, landedIn } from './comment-log.ts';
export { openCommentPictures, commentPictureIn } from './comment-pictures.ts';
export type { CommentPictures } from './comment-pictures.ts';
