import { useSyncExternalStore } from 'react';

/**
 * Words typed and not saved yet, kept in the browser from the first key until
 * the server has them: a reload, Back or a dead server finds them here, and all
 * tabs share them.
 */
export const createDrafts = <
  Draft extends { key: string; pictures?: readonly string[]; text: string },
>(
  storeKey: string,
) => {
  type Drafts = Readonly<Record<string, Draft>>;
  /** in a page with no localStorage left (full, or blocked) the words still live here */
  let raw = '{}';
  let drafts: Drafts = {};
  /** what this page changed and could not store: it stands over what is stored, by name */
  const ahead = new Map<string, Draft | undefined>();
  const listeners = new Set<() => void>();

  const withAhead = (stored: Drafts): Drafts =>
    Object.fromEntries(
      Object.entries({ ...stored, ...Object.fromEntries(ahead) }).flatMap(
        ([ name, draft ]) => (draft ? [[ name, draft ]] : []),
      ),
    );

  const load = () => {
    let next: string | null = null;
    try {
      next = localStorage.getItem(storeKey);
    } catch {
      // blocked: the copy in memory stays the truth
    }
    if (next === null || next === raw) return;
    raw = next;
    drafts = withAhead(parsed(next) as Drafts);
  };

  /** every change starts from what is stored: another tab's words are in there */
  const change = (...changes: (readonly [string, Draft | undefined])[]) => {
    load();

    for (const [ name, draft ] of changes) ahead.set(name, draft);

    drafts = withAhead(drafts);
    const text = JSON.stringify(drafts);
    try {
      localStorage.setItem(storeKey, text);
      raw = text;
      ahead.clear();
    } catch {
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

  const drop = (name: string) => change([ name, undefined ]);

  load();

  return {
    drop,
    get:     (name: string): Draft | undefined => drafts[ name ],
    /** thrown away and wanted again; what he typed there since stays under it, unless a press has it already */
    restore: (
      name: string,
      draft: Draft,
      isPressed: (key: string) => boolean,
    ) => {
      load();
      const typed = drafts[ name ];
      change([
        name,
        typed && !isPressed(typed.key)
          ? {
              ...typed,
              key:      crypto.randomUUID(),
              pictures: [ ...(draft.pictures ?? []), ...(typed.pictures ?? []) ],
              text:     `${ draft.text }\n${ typed.text }`.trim(),
            }
          : draft,
      ]);
    },
    set:    (name: string, draft: Draft) => change([ name, draft ]),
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
