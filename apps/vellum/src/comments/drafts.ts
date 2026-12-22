import type { Address } from '../../wire/index.ts';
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

export interface Draft {
  job:  string;
  /** the id the written line will carry */
  key:  string;
  kind: 'open' | 'reply' | 'resolve' | 'reword';
  text: string;
  /** a new comment's place; without it a reload could not tell what it was about */
  to:   { address: Address; board: string } | { comment: number };
}
