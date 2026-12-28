import { useSyncExternalStore } from 'react';

import { oldWords } from '../disk/index.ts';

/**
 * Words typed and not saved yet, kept in localStorage from the first key until the server has them: a reload, Back or a
 * dead server finds them here, and all tabs share them. With no room there they live in this page alone, and it says so.
 */
export const createDrafts = <Draft extends Words>(storeKey: string) => {
  type Stored = Kept<Draft>;
  type Drafts = Readonly<Record<string, Stored>>;
  let raw = '{}';
  let stored: Drafts = {};
  let drafts: Drafts = {};
  /** lines localStorage has no room for: they stand over what it holds, till another tab stores a newer one */
  const alone = new Map<string, Line<Stored>>();
  /** lines taken from the old store, by what they are called there, till it is written down that they were */
  const owed = new Map<string, string>();
  const takenKey = `${ storeKey }-taken-in`;
  const listeners = new Set<() => void>();

  const show = () => {
    for (const [ name, { at, draft }] of alone) {
      const newer = stored[ name ];
      if (!newer?.at || newer.at <= at) continue;
      const both = withBeside(newer, draft);
      if (both === newer) alone.delete(name);
      else alone.set(name, { at: newer.at, draft: both });
    }

    drafts = Object.fromEntries(
      Object.entries({
        ...stored,
        ...Object.fromEntries(
          [ ...alone ].map(([ name, { draft }]) => [ name, draft ]),
        ),
      }).flatMap(([ name, draft ]) => (draft ? [[ name, draft ]] : [])),
    );
  };

  const load = () => {
    let next: string | null = null;
    try {
      next = localStorage.getItem(storeKey);
    } catch {
      // blocked: the copy in memory stays the truth
    }
    if (next === null || next === raw) return;
    raw = next;
    stored = parsed(next, {}) as Drafts;
    show();
  };

  /** every change starts from what is stored: another tab's words are in there */
  const change = (name: string, draft: Draft | undefined) => {
    load();
    const now = drafts[ name ];
    // a clock set back makes no new word an old one
    const at = Math.max(Date.now(), (alone.get(name)?.at ?? now?.at ?? 0) + 1);
    const beside = now?.beside;
    // with the line empty, what stood beside it is next
    const next = draft ? { ...draft, beside } : beside;
    keep([[ name, { at, draft: next && { ...next, at } }]]);
  };

  const keep = (lines: readonly [string, Line<Stored>][]) => {
    for (const [ name, line ] of lines) alone.set(name, line);

    const taken = takenIn();

    // another tab took it too, and what became of it there counts
    for (const [ called, name ] of owed)
      if (taken.includes(called)) {
        owed.delete(called);
        if (called.startsWith(`${ alone.get(name)?.draft?.key } `))
          alone.delete(name);
      }

    show();
    // first, so no tab puts a line back that is saved here
    const isNoted =
      owed.size === 0 || put(takenKey, [ ...taken, ...owed.keys() ]);
    // no room: the page says so
    if (put(storeKey, drafts)) {
      raw = JSON.stringify(drafts);
      stored = drafts;
      alone.clear();
      if (isNoted) owed.clear();
    } else if (owed.size > 0 && isNoted) put(takenKey, taken);

    for (const listener of listeners) listener();
  };

  const takenIn = () => {
    try {
      return parsed(localStorage.getItem(takenKey), []) as string[];
    } catch {
      return [];
    }
  };
  /** what an earlier build put into its other store. It stays there for that build, so what was taken is written down */
  const takeOldWords = async () => {
    const found = (await oldWords()).filter(([[ of ]]) => of === storeKey);
    load();
    const taken = takenIn();
    const lines = found.flatMap(([[ , name ], old ]): [string, Line<Stored>][] => {
      const there = old as Old<Stored>;
      const now = drafts[ name ];
      if (!there || 'isGone' in there)
        // words with no time are older: that build had no room to take them out of localStorage too
        return now && (there?.at ?? 1) > (now.at ?? 0)
          ? [[ name, { at: there?.at ?? 1, draft: undefined }]]
          : [];
      // a part's line keeps its key while he types
      const called = `${ there.key } ${ there.at }`;
      if (taken.includes(called)) return [];
      owed.set(called, name);
      const isNewer = (there.at ?? 0) > (now?.at ?? 0);
      const draft = isNewer
        ? withBeside(there, now)
        : withBeside(now ?? there, now && there);
      const at = Math.max(Date.now(), now?.at ?? 0, there.at ?? 0) + 1;

      return [[ name, { at, draft: { ...draft, at } }]];
    });
    if (lines.length > 0) keep(lines);
  };

  const subscribe = (listener: () => void) => {
    // another tab wrote, and there may be room again
    const handleStorage = () => {
      load();
      if (alone.size > 0) keep([]);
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

  const drop = (name: string) => change(name, undefined);
  /** a line thrown away is no loss */
  const isKept = () => ![ ...alone.values() ].some(({ draft }) => draft);

  load();
  if ('indexedDB' in globalThis) {
    // a store that can't be read now is read by the next page
    takeOldWords().catch(() => {});
    window.addEventListener('beforeunload', (event) => {
      if (!isKept()) event.preventDefault();
    });
  }

  return {
    drop,
    get:     (name: string): Draft | undefined => drafts[ name ],
    now:     () => drafts,
    /** thrown away and wanted again; what he typed there since stays under it, unless a press has it already */
    restore: (
      name: string,
      draft: Draft,
      isPressed: (key: string) => boolean,
    ) => {
      load();
      const typed = drafts[ name ];
      change(
        name,
        typed && !isPressed(typed.key) ? joined(draft, typed) : draft,
      );
    },
    set:    change as (name: string, draft: Draft) => void,
    /** the save landed: the words leave the line, unless he typed more meanwhile */
    settle: (name: string, saved: Draft) => {
      load();
      if (drafts[ name ]?.key === saved.key) drop(name);
    },
    use:       () => useSyncExternalStore(subscribe, () => drafts),
    /** false: a reload takes what he typed last */
    useIsKept: () => useSyncExternalStore(subscribe, isKept),
  };
};

/** beside a line with words that the browser did not take */
export const NOT_KEPT =
  'your browser has no room to keep these words: a reload loses them. Save them with Enter, or copy them';

const put = (key: string, value: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));

    return true;
  } catch {
    return false;
  }
};

const parsed = (text: string | null, none: object): object => {
  try {
    const value: unknown = JSON.parse(text ?? '');

    return typeof value === 'object' && value !== null ? value : none;
  } catch {
    return none;
  }
};

const joined = <Draft extends Words>(first: Draft, second: Draft): Draft => ({
  ...first,
  ...second,
  ...(first.over && {
    over: [ ...new Set([ ...first.over, ...(second.over ?? []) ]) ],
  }),
  key:      crypto.randomUUID(),
  pictures: [
    ...new Set([ ...(first.pictures ?? []), ...(second.pictures ?? []) ]),
  ],
  text: `${ first.text }\n${ second.text }`.trim(),
});

/** `first` stands in the line, and what `other` has of its own stands behind all that waits beside it already */
const withBeside = <Stored extends Kept<Words>>(
  first: Stored,
  other: Stored | undefined,
): Stored => {
  if (!other) return first;
  const hasAll =
    first.text.includes(other.text.trim()) &&
    (other.pictures ?? []).every((one) => first.pictures?.includes(one));
  if (hasAll) return withBeside(first, other.beside as Stored | undefined);
  if (first.beside) {
    const beside = withBeside(first.beside, other);

    return beside === first.beside ? first : { ...first, beside };
  }

  // a key is saved once, and these are other words
  const key = other.key === first.key ? crypto.randomUUID() : other.key;

  return { ...first, beside: { ...other, key } };
};

export interface Words {
  key:       string;
  /** what these words take the place of */
  over?:     readonly string[];
  pictures?: readonly string[];
  text:      string;
}

type Kept<Draft> = Draft & {
  /** the time of its last change */
  at?:     number;
  /** other words of the same line, from the other store of an earlier build: next in the line once it is empty */
  beside?: Kept<Draft> | undefined;
};

interface Line<Draft> {
  at:    number;
  /** none: thrown away, or saved */
  draft: Draft | undefined;
}

/** null: thrown away, by a page of a still older build */
type Old<Draft> = Draft | { at: number; isGone: true } | null | undefined;
