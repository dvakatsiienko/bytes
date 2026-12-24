import { useSyncExternalStore } from 'react';

import { onWordsDisk } from '../disk/index.ts';

/**
 * Words typed and not saved yet, kept in the browser from the first key until
 * the server has them: a reload, Back or a dead server finds them here, and all
 * tabs share them. With no room in localStorage they go to IndexedDB, which has
 * room of its own; when that takes none either, the page says so beside the line.
 * A line carries the time of its last change, so the newest wins wherever it lies.
 */
export const createDrafts = <Draft extends Words>(storeKey: string) => {
  type Stored = Draft & Timed;
  type Drafts = Readonly<Record<string, Stored>>;
  /** in a page with no localStorage left (full, or blocked) the words still live here */
  let raw = '{}';
  let stored: Drafts = {};
  let drafts: Drafts = {};
  /** lines localStorage has no room for, of every tab: they stand over what it holds, by name */
  const ahead = new Map<string, Line<Stored>>();
  /** lines the disk does not know yet, each with the time of its change: to be put there, or to go from there */
  const toDisk = new Map<string, number>();
  /** how a line stood before he changed it here, while what an earlier page left on the disk is not read yet */
  const before = new Map<string, Stored | undefined>();
  /** the last change of a line that another tab told of: what the disk holds from before it is older */
  const heard = new Map<string, number>();
  /** the last change of a line that this page knows of, a line thrown away too: a tab that slept may still tell of an older one */
  const latest = new Map<string, number>();
  let isTakenBack = false;
  let isWriting = false;
  /** the disk took nothing the last time */
  let isRefused = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  let channel: BroadcastChannel | undefined;

  const show = () => {
    for (const [ name, { at }] of ahead)
      if ((stored[ name ]?.at ?? 0) > at) ahead.delete(name);

    drafts = Object.fromEntries(
      Object.entries({
        ...stored,
        ...Object.fromEntries(
          [ ...ahead ].map(([ name, { draft }]) => [ name, draft ]),
        ),
      }).flatMap(([ name, draft ]) => (draft ? [[ name, draft ]] : [])),
    );
  };
  const tell = () => {
    for (const listener of listeners) listener();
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
    stored = parsed(next) as Drafts;
    show();
  };

  /** every change starts from what is stored: another tab's words are in there */
  const change = (...changes: (readonly [string, Draft | undefined])[]) => {
    load();
    keep(
      changes.map(([ name, draft ]) => {
        if (!isTakenBack && !before.has(name)) before.set(name, drafts[ name ]);
        const last = ahead.get(name)?.at ?? drafts[ name ]?.at ?? 0;
        // a clock set back makes no new word an old one
        const at = Math.max(Date.now(), last + 1);

        return [ name, { at, draft: draft && { ...draft, at } }];
      }),
    );
  };

  const keep = (lines: [string, Line<Stored>][]) => {
    for (const [ name, line ] of lines) {
      ahead.set(name, line);
      toDisk.set(name, line.at);
      latest.set(name, line.at);
    }

    show();
    const text = JSON.stringify(drafts);
    let isStored = false;
    try {
      localStorage.setItem(storeKey, text);
      isStored = true;
    } catch {
      // no room: they go to the disk
    }
    channel?.postMessage({
      isStored,
      lines: isStored ? [ ...ahead ] : lines,
    } satisfies News<Stored>);

    if (isStored) {
      raw = text;
      stored = drafts;

      for (const [ name, { at }] of ahead) toDisk.set(name, at);

      ahead.clear();
    }
    void write();
    tell();
  };

  /** another tab changed them; what it has no room for, no other event tells, and this page keeps it too */
  const hear = (news: News<Stored> | typeof HELLO) => {
    if (news === HELLO) {
      if (ahead.size > 0)
        channel?.postMessage({
          isStored: false,
          lines:    [ ...ahead ],
        } satisfies News<Stored>);

      return;
    }
    const { isStored, lines } = news;

    for (const [ name, line ] of lines) {
      const known = latest.get(name) ?? 0;
      const isOld = known > line.at;
      // words he typed over before they were told of here: the disk may hold them, and brings them back beside his
      if (!(isOld && line.draft && before.has(name)))
        heard.set(name, Math.max(line.at, heard.get(name) ?? 0));
      if (isOld) continue;
      latest.set(name, line.at);
      if (isStored) ahead.delete(name);
      else if (known < line.at) {
        ahead.set(name, line);
        toDisk.set(name, line.at);
      }
    }

    load();
    show();
    void write();
    tell();
  };

  /** one at a time; what is typed meanwhile goes in the next round. What the disk refused is tried again */
  const write = async () => {
    if (isWriting) return;
    isWriting = true;
    try {
      if (!isTakenBack) await takeBack();

      while (toDisk.size > 0) {
        for (const [ name, at ] of toDisk) {
          await writeLine(name, at);
          if (toDisk.get(name) === at) toDisk.delete(name);
        }
      }
      isRefused = false;
    } catch {
      isRefused = true;
      retry ??= setTimeout(() => {
        retry = undefined;
        void write();
      }, RETRY_MS);
    }
    isWriting = false;
    tell();
  };

  /** never over a newer one of another tab */
  const writeLine = (name: string, at: number) =>
    onWordsDisk('readwrite', (store) => {
      const place = [ storeKey, name ];
      const there = store.get(place) as IDBRequest<OnDisk<Stored>>;
      there.addEventListener('success', () => {
        if ((there.result?.at ?? 0) > at) return;
        const line = ahead.get(name);
        if (line) store.put(line.draft ?? { at: line.at, isGone: true }, place);
        else store.delete(place);
      });

      return there;
    });

  /** what an earlier page had no room for */
  const takeBack = async () => {
    const names = (await onWordsDisk('readonly', (store) =>
      store.getAllKeys(IDBKeyRange.bound([ storeKey ], [ storeKey, []])),
    )) as [string, string][];
    const found: [string, OnDisk<Stored>][] = [];

    for (const [ , name ] of names)
      found.push([
        name,
        (await onWordsDisk('readonly', (store) =>
          store.get([ storeKey, name ]),
        )) as OnDisk<Stored>,
      ]);

    load();
    isTakenBack = true;
    const lines = found.flatMap(([ name, there ]): [string, Line<Stored>][] => {
      const now = drafts[ name ];
      const isChanged = before.has(name);
      const was = isChanged ? before.get(name) : now;
      const order = orderOf(there, was, heard.get(name));
      if (order === 'older') {
        toDisk.set(name, Math.max(was?.at ?? 0, toDisk.get(name) ?? 0));

        return [];
      }
      const at =
        Math.max(Date.now(), now?.at ?? 0, ahead.get(name)?.at ?? 0) + 1;
      if (!there || 'isGone' in there) {
        // words with no time are older: an earlier build had no room to take them out of localStorage too
        if (there !== undefined && was && !isChanged && (there?.at || !was.at))
          return [[ name, { at: there?.at ?? at, draft: undefined }]];
        toDisk.set(name, Math.max(there?.at ?? 0, toDisk.get(name) ?? 0));

        return [];
      }
      if (!now || (order === 'newer' && !isChanged)) {
        // over what he rubbed out here meanwhile
        const time = isChanged ? at : (there.at ?? at);

        return [[ name, { at: time, draft: { ...there, at: time } }]];
      }

      return [[ name, { at, draft: { ...bothOf(there, now), at } }]];
    });
    before.clear();
    if (lines.length > 0) keep(lines);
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
  /** words that stand in this page alone; a line thrown away is no loss */
  const isAlone = () =>
    [ ...toDisk.keys() ].some((name) => ahead.get(name)?.draft);
  const isKept = () => !(isRefused && isAlone());

  load();
  // blocked: there is nothing to take back
  if ('indexedDB' in globalThis) {
    channel = new BroadcastChannel(storeKey);
    channel.addEventListener('message', (event) =>
      hear(event.data as News<Stored> | typeof HELLO),
    );
    // the others tell what no store has yet
    channel.postMessage(HELLO);
    void write();
    window.addEventListener('beforeunload', (event) => {
      if (isAlone()) event.preventDefault();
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
      change([
        name,
        typed && !isPressed(typed.key) ? joined(draft, typed) : draft,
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
    useIsKept: () => useSyncExternalStore(subscribe, isKept),
  };
};

const HELLO = 'what do you hold?';
const RETRY_MS = 5000;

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

/** a line on the disk against how it stood here, or what another tab told of it; a page of an older build wrote no time, so there nobody can tell */
const orderOf = (
  there: Timed | null | undefined,
  was: Timed | undefined,
  heard = 0,
) => {
  if (there?.at && there.at <= Math.max(was?.at ?? 0, heard)) return 'older';
  if (!was) return 'newer';

  return there?.at && was.at ? 'newer' : 'unknown';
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

/** two states of one line, and both may hold words the other has not */
const bothOf = <Draft extends Words>(there: Draft, here: Draft): Draft => {
  const both = joined(there, here);

  // one of them has it all: it keeps its key, so a press that is on its way with it still empties the line
  for (const { key, text } of [ here, there ])
    if (text.startsWith(here.text) && text.startsWith(there.text))
      return { ...both, key, text };

  return both;
};

interface Words {
  key:       string;
  /** what these words take the place of */
  over?:     readonly string[];
  pictures?: readonly string[];
  text:      string;
}

interface Timed {
  at?: number;
}

interface Line<Draft> {
  at:    number;
  /** none: thrown away, or saved */
  draft: Draft | undefined;
}

interface News<Draft> {
  /** localStorage has them, else they are on their way to the disk */
  isStored: boolean;
  lines:    [string, Line<Draft>][];
}
/** null: thrown away, by a page of an older build */
type OnDisk<Draft> = (Timed & { isGone: true }) | Draft | null | undefined;
