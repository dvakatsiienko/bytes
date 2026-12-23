import type { Address, CanvasSpot, JobView } from '../../wire/index.ts';
import { spokenName } from '@/comments/spoken.ts';
import { createDrafts } from '@/drafts';

/** the words typed in a comment's line and not saved yet: a new comment, a reply, or new words for an old one */
const lines = createDrafts<Draft>('unsaved-comments');

export const useDrafts = lines.use;
export const draftOf = lines.get;
export const dropDraft = lines.drop;
export const settleDraft = lines.settle;
export const restoreDraft = lines.restore;

export const lineName = (
  job: string,
  kind: 'open' | 'reply' | 'reword',
  what: number | string,
) => `${ job }/${ kind }/${ what }`;

/** new words get a new key, so the server takes them even when an earlier try landed unheard */
export const typeLine = (
  name: string,
  about: Omit<Draft, 'key' | 'text'>,
  text: string,
) => {
  if (text === '') dropDraft(name);
  else lines.set(name, { ...about, key: crypto.randomUUID(), text });
};

/** what a line is about, in words; one under a comment has that one's number alone */
export const calledIn = (to: Draft[ 'to' ]) => {
  if ('comment' in to) return `#${ to.comment }`;

  return 'spot' in to ? to.called : spokenName(to.address);
};

/** where comments are said, a job or a canvas: a canvas has no asks and no boards, and its name is its home */
export type CommentHome = Pick<
  JobView,
  'asks' | 'boards' | 'brokenComments' | 'comments' | 'name' | 'round'
>;

/** where a new comment goes */
export type NewPlace =
  | { address: Address; board: string }
  | { called: string; drawing: number; spot: CanvasSpot };

export interface Draft {
  /** the job, or the home of a canvas */
  job:       string;
  /** the id the written line will carry */
  key:       string;
  kind:      'open' | 'reply' | 'resolve' | 'reword';
  /** by name; each is in the browser's store or on the server */
  pictures?: readonly string[];
  text:      string;
  /** a new comment's place; without it a reload could not tell what it was about */
  to:        NewPlace | { comment: number };
}
