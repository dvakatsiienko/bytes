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
  const listeners = new Set<() => void>();

  const show = () => {
    for (const [ name, { at }] of alone)
      if ((stored[ name ]?.at ?? 0) > at) alone.delete(name);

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

    show();
    const text = JSON.stringify(drafts);
    try {
      localStorage.setItem(storeKey, text);
      raw = text;
      stored = drafts;
      alone.clear();
    } catch {
      // no room: the page says so
    }

    for (const listener of listeners) listener();
  };

  /** what an earlier build put into its other store. It stays there for that build, so what was taken is written down */
  const takeInOld = async () => {
    const found = (await oldWords()).filter(([[ of ]]) => of === storeKey);
    load();
    const takenKey = `${ storeKey }-taken-in`;
    const taken = new Set(
      parsed(localStorage.getItem(takenKey), []) as string[],
    );
    const fresh: string[] = [];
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
      if (taken.has(called)) return [];
      fresh.push(called);
      const draft = now ? bothOf(there, now) : there;
      const at = Math.max(Date.now(), now?.at ?? 0, there.at ?? 0) + 1;

      return [[ name, { at, draft: { ...draft, at } }]];
    });
    if (lines.length > 0) keep(lines);
    if (fresh.length > 0 && alone.size === 0)
      localStorage.setItem(takenKey, JSON.stringify([ ...taken, ...fresh ]));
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
    takeInOld().catch(() => {});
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

/** two states of one line: the newer one stands in it, and the other beside it when it has something of its own */
const bothOf = <Stored extends Kept<Words>>(
  there: Stored,
  now: Stored,
): Stored => {
  const isNewer = (there.at ?? 0) > (now.at ?? 0);
  const [ first, other ] = isNewer ? [ there, now ] : [ now, there ];
  const hasAll =
    first.text.includes(other.text.trim()) &&
    (other.pictures ?? []).every((one) => first.pictures?.includes(one));
  if (hasAll) return { ...first, beside: now.beside };

  return {
    ...first,
    beside: {
      ...other,
      beside: now.beside,
      // a key is saved once, and these are other words
      key:    other.key === first.key ? crypto.randomUUID() : other.key,
    },
  };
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
