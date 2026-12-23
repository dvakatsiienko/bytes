import { useSyncExternalStore } from 'react';

import type { Draft } from '@/comments/drafts.ts';
import { addPicture } from '@/comments/drafts.ts';
import { keepPicture } from '@/pictures';
import { offerUndo } from '@/undo';

/**
 * Pictures on their way into a line. A large one takes a moment, and he may be
 * done with the line, or gone from it, before that: whatever saves the line
 * waits for them here, so his words never go without a picture he put there.
 */
const lines = new Map<string, Adding>();
const listeners = new Set<() => void>();

const change = (name: string, next: Partial<Adding>) => {
  const line = { ...(lines.get(name) ?? NOTHING), ...next };
  if (line.count === 0 && line.refusals.length === 0 && !line.save)
    lines.delete(name);
  else lines.set(name, line);

  for (const listener of listeners) listener();
};

export const isAdding = (name: string) => (lines.get(name)?.count ?? 0) > 0;

export const addPictures = async (
  name: string,
  about: Omit<Draft, 'key' | 'pictures' | 'text'>,
  files: readonly File[],
) => {
  change(name, {
    count:    (lines.get(name)?.count ?? 0) + files.length,
    refusals: [],
  });

  // one after another, so they stand in the order he had them
  for (const file of files) {
    let refusal: string[] = [];
    try {
      addPicture(name, about, await keepPicture(file));
    } catch (error) {
      refusal = [
        `${ file.name || 'that' } is not added: ${ (error as Error).message }`,
      ];
    }
    const { count, refusals } = lines.get(name) ?? NOTHING;
    change(name, { count: count - 1, refusals: [ ...refusals, ...refusal ] });
  }
  if (isAdding(name)) return;
  const { refusals, save } = lines.get(name) ?? NOTHING;
  change(name, { save: undefined });
  if (!save) return;
  // he is done with the line, so what it lacks is told beside it
  change(name, { refusals: [] });

  for (const refusal of refusals) offerUndo(refusal);

  save.do();
};

/** true when the save waits for a picture; what ends the comment is not put aside by a plain save behind it */
export const isPutOff = (name: string, save: Save) => {
  const line = lines.get(name);
  if (!line || line.count === 0) return false;
  if (!(line.save?.isEnd && !save.isEnd)) change(name, { save });

  return true;
};

/** he is back in the line: it is saved when he leaves it again. More words end a resolve too: it meant what stood there */
export const stayIn = (name: string, isTyping = false) => {
  const line = lines.get(name);
  if (line?.save && (isTyping || !line.save.isEnd))
    change(name, { save: undefined });
};

export const forgetRefusals = (name: string) => {
  if (lines.get(name)?.refusals.length) change(name, { refusals: [] });
};

export const useAdding = (name: string) =>
  useSyncExternalStore(subscribe, () => lines.get(name) ?? NOTHING);

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const NOTHING: Adding = { count: 0, refusals: [] };

interface Save {
  do:     () => void;
  /** it resolves the comment too */
  isEnd?: boolean;
}

interface Adding {
  /** how many are on their way */
  count:    number;
  /** what was not taken since he added the last ones, and why */
  refusals: readonly string[];
  save?:    Save | undefined;
}
