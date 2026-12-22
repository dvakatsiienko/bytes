import { useSyncExternalStore } from 'react';

/**
 * The words typed under an ask and not saved yet, kept in the browser from the
 * first key until the server has them. A reload, Back, a dead server or a new
 * round finds them here. The key carries the question: an id used again for
 * another question never shows the old words as its own.
 */

// it outlives the app's name, so the name is not in it
const STORE_KEY = 'unsaved-notes';

/** in a page with no localStorage left (full, or blocked) the words still live here */
let raw = '{}';
let drafts: Drafts = {};

const load = () => {
  let next: string | null = null;
  try {
    next = localStorage.getItem(STORE_KEY);
  } catch {
    // blocked: the copy in memory stays the truth
  }
  if (next === null || next === raw) return;
  raw = next;
  drafts = parseDrafts(next);
};

const parseDrafts = (text: string): Drafts => {
  try {
    const value: unknown = JSON.parse(text);

    return typeof value === 'object' && value !== null ? (value as Drafts) : {};
  } catch {
    return {};
  }
};

const store = (next: Drafts) => {
  drafts = next;
  raw = JSON.stringify(next);
  try {
    localStorage.setItem(STORE_KEY, raw);
  } catch {
    // full or blocked: the words stay in this page until they are saved
  }

  for (const listener of listeners) listener();
};

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  // another tab wrote
  const handleStorage = () => {
    load();
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
};

load();

export const useDrafts = () => useSyncExternalStore(subscribe, () => drafts);

export const draftKey = (job: string, ask: { id: string; question: string }) =>
  `${ job }/${ ask.id }/${ ask.question }`;

export const draftOf = (key: string): Draft | undefined => drafts[ key ];

/** new words get a new key, so the server takes them even when an earlier try landed unheard */
export const typeDraft = (
  job: string,
  ask: { id: string; question: string },
  text: string,
) => {
  const key = draftKey(job, ask);
  if (text === '') dropDraft(key);
  else
    store({
      ...drafts,
      [ key ]: {
        ask:      ask.id,
        job,
        key:      crypto.randomUUID(),
        question: ask.question,
        text,
      },
    });
};

export const dropDraft = (key: string) => {
  const { [ key ]: _dropped, ...rest } = drafts;
  store(rest);
};

/** the save landed: the words leave the line, unless he typed more meanwhile */
export const settleDraft = (key: string, saved: Draft) => {
  if (drafts[ key ]?.key === saved.key) dropDraft(key);
};

export type Drafts = Readonly<Record<string, Draft>>;
export interface Draft {
  ask:      string;
  job:      string;
  /** the id the saved line will carry */
  key:      string;
  question: string;
  text:     string;
}
