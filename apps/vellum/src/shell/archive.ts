import { useSyncExternalStore } from 'react';

import type { DeletedBlueprint } from '../../wire/index.ts';
import { navigate } from '@/nav';

/** how the archive under the list stands. The undo of a delete may ask for a name after he left the list, so it is no state of the list */
let archive: Archive = { isOpen: false };
const listeners = new Set<() => void>();
let lists = 0;

export const setArchive = (next: Archive) => {
  archive = next;

  for (const listener of listeners) listener();
};

/** its name turns into a line, for a new one; `why` the server keeps it from the old one, where the list can't know */
export const askName = (
  one: Pick<DeletedBlueprint, 'undoes'> & { folder?: string | undefined },
  why?: string,
) => {
  setArchive({
    asks:   { does: 'recover', folder: one.folder, undoes: one.undoes, why },
    isOpen: true,
  });
  if (lists === 0) navigate('/blueprint');
};

/** its line is gone, and the rest stays as it is; with none named whichever is open */
export const endAsking = (
  one?: Pick<DeletedBlueprint, 'folder' | 'undoes'>,
) => {
  if (!one || isAsked(one, archive.asks))
    setArchive({ isOpen: archive.isOpen });
};

export const isAsked = (
  { folder, undoes }: Pick<DeletedBlueprint, 'folder' | 'undoes'>,
  asks: Asks | undefined,
) =>
  asks !== undefined &&
  // a damaged one has no `undoes`, and there may be two
  (asks.folder === undefined ? asks.undoes === undoes : asks.folder === folder);

export const useArchive = () => useSyncExternalStore(subscribe, () => archive);
const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** a list is on the page; returns the way to say that it went */
export const standsHere = () => {
  lists += 1;

  return () => {
    lists -= 1;
    // no line opens by itself when he comes back
    if (lists === 0) endAsking();
  };
};

/** `asks` is the one whose name is a line now, and what that is for */
export interface Archive {
  asks?:  Asks;
  isOpen: boolean;
}

interface Asks {
  does:    'recover' | 'rename';
  /** none before the list told where it lies */
  folder?: string | undefined;
  undoes:  string;
  why?:    string | undefined;
}
