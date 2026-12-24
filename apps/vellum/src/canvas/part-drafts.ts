import type { ShapeTool } from '@/canvas/draw.ts';
import { createDrafts } from '@/drafts';

/** the words he types in a part, and a new shape with them, until its line is left: a reload, a dead server and a deleted part find them here */
const drafts = createDrafts<PartDraft>('unsaved-parts');

export const usePartDrafts = drafts.use;
export const usePartsKept = drafts.useIsKept;
export const partDraftOf = drafts.get;
export const dropPartDraft = drafts.drop;
export const keepPartDraft = drafts.set;

const held = new Map<string, () => void>();
/** those he writes in, while others are still asked for */
const claimed = new Set<string>();
/** a line is one window's at a time, and free again once that one is gone; false when another writes in it */
export const holdPartDraft = (name: string, signal?: AbortSignal) =>
  new Promise<boolean>((resolve) => {
    if (!signal) claimed.add(name);
    if (held.has(name)) {
      resolve(true);

      return;
    }
    navigator.locks
      .request(
        `vellum-line/${ name }`,
        signal ? { signal } : { ifAvailable: true },
        (lock) => {
          resolve(lock !== null);
          if (!lock && !signal) claimed.delete(name);

          return (
            lock &&
            new Promise<void>((done) => {
              held.set(name, done);
            })
          );
        },
      )
      .catch(() => resolve(false));
  });
export const letGoOfPartDraft = (name: string) => {
  held.get(name)?.();
  held.delete(name);
  claimed.delete(name);
};

/** the first line of this drawing that no window writes in */
export const takeLeftDraft = async (home: string, signal: AbortSignal) => {
  // a page that is loaded anew still has its own for a moment
  const soon = AbortSignal.any([ signal, AbortSignal.timeout(LEFT_MS) ]);
  const names = Object.entries(drafts.now()).flatMap(([ name, draft ]) =>
    draft.home === home ? [ name ] : [],
  );
  const found = await Promise.all(
    names.map(async (name) => ((await holdPartDraft(name, soon)) ? name : '')),
  );
  const [ first, ...others ] = found.filter(
    (name) => name !== '' && drafts.get(name) !== undefined,
  );

  for (const name of found)
    if (name !== '' && !claimed.has(name) && (name !== first || signal.aborted))
      letGoOfPartDraft(name);

  return signal.aborted ? undefined : { left: others.length, name: first };
};
const LEFT_MS = 1000;

type Pair = [number, number];

export interface PartDraft {
  home: string;
  /** the id of the edit it will be: sent twice, it lands once */
  key:  string;
  text: string;
  to:
    | {
        /** its place in the file */
        at:    Pair;
        in?:   string | undefined;
        is:    'new';
        kind:  ShapeTool;
        /** none for one that is as large as its words */
        size?: Pair | undefined;
      }
    | {
        /** a new arrow, and the parts it joins */
        from: string;
        is:   'arrow';
        to:   string;
      }
    | {
        is:   'old';
        part: string;
        /** what it said when he began */
        was:  string;
      };
}
