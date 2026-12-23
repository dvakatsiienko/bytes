import { useSyncExternalStore } from 'react';

import { onWordsDisk } from '../disk/index.ts';

/**
 * Words typed and not saved yet, kept in the browser from the first key until
 * the server has them: a reload, Back or a dead server finds them here, and all
 * tabs share them. With no room in localStorage they go to IndexedDB, which has
 * room of its own; when that takes none either, the page says so beside the line.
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
  /** neither store took what he typed last: it lives as long as this page does */
  let isKept = true;
  /** how many changes are on their way to the disk, and not there yet */
  let spilling = 0;
  /** lines he changed in this page: what the disk holds of them is older */
  const touched = new Set<string>();
  /** lines localStorage took, so that the disk must not give an older one back, whichever tab put it there */
  const stale = new Set<string>();
  let writes = Promise.resolve();
  const tell = () => {
    for (const listener of listeners) listener();
  };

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

    for (const [ name, draft ] of changes) {
      ahead.set(name, draft);
      touched.add(name);
    }

    drafts = withAhead(drafts);
    const text = JSON.stringify(drafts);
    try {
      localStorage.setItem(storeKey, text);
      raw = text;

      for (const name of ahead.keys()) stale.add(name);

      ahead.clear();
      isKept = true;
      writes = writes.then(clear);
    } catch {
      spilling += 1;
      writes = writes.then(spill);
    }
    tell();
  };

  /** in turn, so an older word never lands on a newer one; what was typed meanwhile goes with the first that runs */
  const spill = async () => {
    const lines = [ ...ahead ];
    try {
      for (const [ name, draft ] of lines)
        await onWordsDisk('readwrite', (store) =>
          store.put(draft ?? null, [ storeKey, name ]),
        );
      isKept = true;
    } catch {
      // one thrown away is no loss
      isKept = ![ ...ahead.values() ].some(Boolean);
    }
    spilling -= 1;
    tell();
  };

  const clear = async () => {
    for (const name of stale) {
      stale.delete(name);
      if (!ahead.has(name))
        await onWordsDisk('readwrite', (store) =>
          store.delete([ storeKey, name ]),
        ).catch(() => {});
    }
  };

  /** what an earlier page had no room for */
  const takeBack = async () => {
    const names = (await onWordsDisk('readonly', (store) =>
      store.getAllKeys(IDBKeyRange.bound([ storeKey ], [ storeKey, []])),
    )) as [string, string][];
    const lines: [string, Draft | undefined][] = [];

    for (const [ , name ] of names) {
      const draft = (await onWordsDisk('readonly', (store) =>
        store.get([ storeKey, name ]),
      )) as Draft | null | undefined;
      lines.push([ name, draft ?? undefined ]);
    }
    const older = lines.filter(([ name ]) => !touched.has(name));
    if (older.length > 0) change(...older);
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
  // blocked: there is nothing to take back
  if ('indexedDB' in globalThis) {
    writes = takeBack().catch(() => {});
    window.addEventListener('beforeunload', (event) => {
      if (!isKept || spilling > 0) event.preventDefault();
    });
  }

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
    use:       () => useSyncExternalStore(subscribe, () => drafts),
    /** false: a reload takes what he typed last */
    useIsKept: () => useSyncExternalStore(subscribe, () => isKept),
  };
};

/** beside a line with words that no store took */
export const NOT_KEPT =
  'your browser has no room to keep these words: a reload loses them. Save them with Enter, or copy them';

const parsed = (text: string): object => {
  try {
    const value: unknown = JSON.parse(text);

    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
};
