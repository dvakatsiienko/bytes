import { useSyncExternalStore } from 'react';

import {
  inOldNames,
  inOurNames,
  nameInOld,
  nameInOurs,
} from '../../wire/index.ts';
import { oldWords } from '../disk/index.ts';

/**
 * Words typed and not saved yet, kept in localStorage from the first key until the server has them: a reload, Back or a
 * dead server finds them here, and all tabs share them. With no room there they live in this page alone, and it says so.
 * Tabs that write at the same moment lose each other's words, so a page writes only when he does something in it.
 */
export const createDrafts = <Draft extends Words>(storeKey: string) => {
  type Stored = Kept<Draft>;
  type Drafts = Readonly<Record<string, Stored>>;
  let raw = '{}';
  let stored: Drafts = {};
  let drafts: Drafts = {};
  /** what this page did to a line and localStorage has no room for. Another tab's words are never in it, or those it ticks would come back */
  const alone = new Map<string, Change<Stored>>();
  const takenKey = `${ storeKey }-taken-in`;
  const listeners = new Set<() => void>();

  /** the texts of a line, the newest first: the first stands in it, the others beside it */
  const textsOf = (name: string): readonly Text<Stored>[] => {
    const { gone = [], own = [] } = alone.get(name) ?? {};
    const texts: Text<Stored>[] = [];

    for (const draft of [ ...own, ...flat(stored[ name ]) ].toSorted(
      (a, b) => (b.at ?? 0) - (a.at ?? 0),
    )) {
      const id = idOf(draft);
      if (gone.includes(id)) continue;
      const whole = texts.find((one) => hasAll(one.draft, draft));
      if (whole) {
        whole.ids.push(id);
        whole.folded.push({ draft, folded: [], ids: [ id ] });
        if (draft.took)
          whole.draft = {
            ...whole.draft,
            took: [ ...new Set([ ...(whole.draft.took ?? []), ...draft.took ]) ],
          };
      } else texts.push({ draft, folded: [], ids: [ id ] });
    }

    return texts;
  };

  const show = () => {
    const taken = takenIn();
    const lines = new Map<string, Stored | undefined>(Object.entries(stored));

    for (const [ name, line ] of alone) {
      // one of the old store that another tab took in too, and he did not change here: what became of it there counts
      const own = line.own.filter(
        (draft) =>
          !(draft.took?.includes(idOf(draft)) && taken.includes(idOf(draft))),
      );
      alone.set(name, { ...line, own });
      const shown = nested(textsOf(name).map(({ draft }) => draft));
      if (JSON.stringify(shown) === JSON.stringify(nested(flat(stored[ name ]))))
        alone.delete(name);
      lines.set(name, shown);
    }

    drafts = Object.fromEntries(
      [ ...lines ].flatMap(([ name, draft ]) => (draft ? [[ name, draft ]] : [])),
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
    stored = linesIn(next);
    show();
  };

  /** what is stored, each line under the name it has now. Under both, a tab of the build before typed there too: his words stand beside each other */
  const linesIn = (text: string): Drafts => {
    const lines: Record<string, Stored> = {};

    for (const [ name, line ] of Object.entries(parsed(text, {}) as Drafts)) {
      const now = nameInOurs(name);
      const known = JSON.parse(inOurNames(JSON.stringify(line))) as Stored;
      const texts = [ ...flat(lines[ now ]), ...flat(known) ].toSorted(
        (a, b) => (b.at ?? 0) - (a.at ?? 0),
      );
      lines[ now ] = (lines[ now ] && nested(texts)) ?? known;
    }

    return lines;
  };

  /** every change starts from what is stored: another tab's words are in there. `draft` takes the place of the text in the line, or of the one with that key */
  const change = (name: string, draft: Draft | undefined, key?: string) => {
    load();
    const texts = textsOf(name);
    const was = key === undefined ? texts[ 0 ] : withKey(texts, key);
    const { gone = [], own = [] } = alone.get(name) ?? {};
    const ids = was?.ids ?? [];
    const took = was?.draft.took;
    // a clock set back makes no new word an old one
    const at = Math.max(Date.now(), (texts[ 0 ]?.draft.at ?? 0) + 1);
    if (!draft) note(took);
    keep([
      [
        name,
        {
          gone: [ ...gone, ...ids ],
          own:  [
            ...(draft ? [{ ...draft, at, beside: undefined, took }] : []),
            ...own
              .filter((one) => !ids.includes(idOf(one)))
              // a key is saved once, and these are other words
              .map((one) =>
                !draft && one.key === was?.draft.key
                  ? { ...one, key: crypto.randomUUID() }
                  : one,
              ),
          ],
        },
      ],
    ]);
    // there may be room for it only now
    if (!draft) note(took);
  };

  const keep = (lines: readonly (readonly [string, Change<Stored>])[]) => {
    for (const [ name, line ] of lines) alone.set(name, line);

    show();

    // each by itself, so a long one holds no other up, and first those that go, for they make room
    for (const name of [ ...alone.keys() ].toSorted(
      (a, b) => Number(a in drafts) - Number(b in drafts),
    )) {
      const { [ name ]: _, ...others } = stored;
      const line = drafts[ name ];
      const next = line ? { ...others, [ name ]: line } : others;
      // no room: the page says so
      const text = asBefore(next);
      if (!put(storeKey, text)) continue;
      raw = text;
      stored = next;
      alone.delete(name);
    }

    for (const listener of listeners) listener();
  };

  /** the old store's lines that were taken in: those in a line say so themselves, in one write with their words, and the list has those that left it */
  const takenIn = () => [
    ...listed(),
    ...Object.values(stored)
      .flatMap((line) => flat(line))
      .flatMap(({ took = [] }) => took),
  ];
  const note = (took: readonly string[] = []) => {
    const list = listed();
    const isNew = took.some((called) => !list.includes(called));
    if (isNew) put(takenKey, JSON.stringify([ ...new Set([ ...list, ...took ]) ]));
  };
  const listed = () => {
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

    for (const [[ , called ], old ] of found) {
      const name = nameInOurs(called);
      const there = JSON.parse(
        inOurNames(JSON.stringify(old ?? null)),
      ) as Old<Stored>;
      const now = drafts[ name ];
      if (!there || 'isGone' in there) {
        const gone = `gone ${ there?.at ?? called }`;
        // words with no time are older: that build had no room to take them out of localStorage too
        if (!now || (there?.at ?? 1) <= (now.at ?? 0) || taken.includes(gone))
          continue;
        drop(name);
        note([ gone ]);
      } else if (!taken.includes(idOf(there))) {
        const { gone = [], own = [] } = alone.get(name) ?? {};
        const line = { ...there, took: [ idOf(there) ] };
        keep([[ name, { gone, own: [ ...own, line ] }]]);
      }
    }
  };

  const subscribe = (listener: () => void) => {
    // another tab wrote
    const handleStorage = ({ key }: StorageEvent) => {
      load();
      if (key === takenKey) show();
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
  const isKept = () => ![ ...alone.values() ].some(({ own }) => own.length > 0);

  load();
  if ('indexedDB' in globalThis) {
    // a store that can't be read now is read by the next page
    takeOldWords().catch(() => {});
    // there may be room again
    const tryAgain = () => {
      load();
      if (alone.size > 0) keep([]);
    };
    window.addEventListener('focus', tryAgain);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) tryAgain();
    });
    window.addEventListener('beforeunload', (event) => {
      tryAgain();
      if (!isKept()) event.preventDefault();
    });
  }

  movers.add((home, before, storeId) => {
    load();

    for (const [ name, line ] of Object.entries(drafts)) {
      if (!name.startsWith(`${ home }/`)) continue;

      for (const { at: _at, took: _took, ...draft } of flat(line)) {
        if (draft.storeId === undefined || draft.storeId === storeId) continue;
        change(`${ before }/${ draft.key }`, {
          ...draft,
          ...('design' in draft ? { design: before } : { home: before }),
        } as unknown as Draft);
        change(name, undefined, draft.key);
      }
    }
  });

  return {
    drop,
    get: (name: string): Draft | undefined => drafts[ name ],
    /** with what another tab typed, also where nothing on the page follows it */
    now: () => {
      load();

      return drafts;
    },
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
    settle: (name: string, saved: Pick<Draft, 'key'>) => {
      load();
      // another tab's newer words may stand before it by now
      if (withKey(textsOf(name), saved.key)) change(name, undefined, saved.key);
    },
    use:       () => useSyncExternalStore(subscribe, () => drafts),
    /** false: a reload takes what he typed last */
    useIsKept: () => useSyncExternalStore(subscribe, isKept),
  };
};

/** every kind of line that was typed on another drawing than this one goes to `before`: under its own name it would stand in the later one */
export const setDraftsAside = (
  home: string,
  before: string,
  storeId: string,
) => {
  for (const move of movers) move(home, before, storeId);
};
const movers = new Set<
  (home: string, before: string, storeId: string) => void
>();

/** beside a line with words that the browser did not take */
export const NOT_KEPT = 'a reload loses these words';

const put = (key: string, text: string) => {
  try {
    localStorage.setItem(key, text);

    return true;
  } catch {
    return false;
  }
};

/** a line at a time, as they are read: what one is about says which of its words are ours */
const asBefore = (lines: Readonly<Record<string, object>>) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(lines).map(([ name, line ]) => [
        nameInOld(name),
        JSON.parse(inOldNames(JSON.stringify(line))) as object,
      ]),
    ),
  );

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

/** a part's line keeps its key while he types */
const idOf = ({ at, key }: Kept<Words>) => `${ key } ${ at }`;

/** a line as its texts, and texts as a line */
const flat = <Stored extends Kept<Words>>(
  line: Stored | undefined,
): readonly Stored[] => {
  if (!line) return [];
  const { beside, ...text } = line;

  return [ text as Stored, ...flat(beside as Stored | undefined) ];
};
const nested = <Stored extends Kept<Words>>([
  first,
  ...others
]: readonly Stored[]): Stored | undefined => {
  if (!first) return undefined;
  const beside = nested(
    // a key is saved once, and these are other words
    others.map((one) =>
      one.key === first.key ? { ...one, key: `${ one.key }-${ one.at }` } : one,
    ),
  );

  return beside ? { ...first, beside } : first;
};
/** what he typed on from the other, and not a text that only happens to be in it */
const hasAll = (whole: Words, other: Words) =>
  whole.text.trim().startsWith(other.text.trim()) &&
  (other.pictures ?? []).every((one) => whole.pictures?.includes(one));

const withKey = <Stored extends Words>(
  texts: readonly Text<Stored>[],
  key: string,
) =>
  [ ...texts, ...texts.flatMap(({ folded }) => folded) ].find(
    ({ draft }) => draft.key === key,
  );

export interface Words {
  key:       string;
  /** what these words take the place of */
  over?:     readonly string[];
  pictures?: readonly string[];
  /** the drawing he typed it on, whatever has its name later */
  storeId?:  string | undefined;
  text:      string;
}

type Kept<Draft> = Draft & {
  /** the time of its last change */
  at?:     number;
  /** other words of the same line, from the other store of an earlier build: next in the line once it is empty */
  beside?: Kept<Draft> | undefined;
  /** the lines of that store these words began as */
  took?:   readonly string[] | undefined;
};

/** by their ids: the texts that went or were typed over, and his own that came */
interface Change<Draft> {
  gone: readonly string[];
  own:  readonly Draft[];
}

interface Text<Draft> {
  draft:  Draft;
  /** those that it has whole */
  folded: Text<Draft>[];
  /** its own and theirs */
  ids:    string[];
}

/** null: thrown away, by a page of a still older build */
type Old<Draft> = Draft | { at: number; isGone: true } | null | undefined;
