import { useSyncExternalStore } from 'react';

/**
 * Words typed and not saved yet, kept in the browser from the first key until
 * the server has them: a reload, Back or a dead server finds them here, and all
 * tabs share them.
 */
export const createDrafts = <Draft extends { key: string }>(
  storeKey: string,
) => {
  type Drafts = Readonly<Record<string, Draft>>;
  /** in a page with no localStorage left (full, or blocked) the words still live here */
  let raw = '{}';
  let drafts: Drafts = {};
  /** the last write did not fit in localStorage, so what is there is older than this */
  let isAhead = false;
  const listeners = new Set<() => void>();

  const load = () => {
    if (isAhead) return;
    let next: string | null = null;
    try {
      next = localStorage.getItem(storeKey);
    } catch {
      // blocked: the copy in memory stays the truth
    }
    if (next === null || next === raw) return;
    raw = next;
    drafts = parsed(next) as Drafts;
  };

  const store = (next: Drafts) => {
    drafts = next;
    raw = JSON.stringify(next);
    try {
      localStorage.setItem(storeKey, raw);
      isAhead = false;
    } catch {
      isAhead = true;
      // full or blocked: the words stay in this page until they are saved
    }

    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void) => {
    // another tab wrote
    const handleStorage = () => {
      load();
      listener();
    };
    // and may have while nobody listened here
    load();
    listeners.add(listener);
    window.addEventListener('storage', handleStorage);

    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', handleStorage);
    };
  };

  /** every change starts from what is stored: another tab's words are in there */
  const change = (next: (before: Drafts) => Drafts) => {
    load();
    store(next(drafts));
  };
  const drop = (name: string) =>
    change(({ [ name ]: _dropped, ...rest }) => rest);

  load();

  return {
    drop,
    get:  (name: string): Draft | undefined => drafts[ name ],
    /** the words leave their line for a name of their own, in one write */
    move: (from: string, to: string, draft: Draft) =>
      change(({ [ from ]: _moved, ...rest }) => ({ ...rest, [ to ]: draft })),
    set: (name: string, draft: Draft) =>
      change((before) => ({ ...before, [ name ]: draft })),
    /** the save landed: the words leave the line, unless he typed more meanwhile */
    settle: (name: string, saved: Draft) => {
      load();
      if (drafts[ name ]?.key === saved.key) drop(name);
    },
    use: () => useSyncExternalStore(subscribe, () => drafts),
  };
};

const parsed = (text: string): object => {
  try {
    const value: unknown = JSON.parse(text);

    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
};
