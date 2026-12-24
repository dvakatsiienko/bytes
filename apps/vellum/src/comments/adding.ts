import { useSyncExternalStore } from 'react';

import type { Draft } from '@/comments/drafts.ts';
import { addPicture, draftOf, takeOutPicture } from '@/comments/drafts.ts';
import { isPressed, lookAgain } from '@/outbox';
import { keepPicture, letFall } from '@/pictures';
import { offerUndo } from '@/undo';

/** what was not taken into a line since he added the last pictures, and why, by the line's name */
const refused = new Map<string, readonly string[]>();
const listeners = new Set<() => void>();

const change = (name: string, refusals: readonly string[]) => {
  if (refusals.length === 0) refused.delete(name);
  else refused.set(name, refusals);

  for (const listener of listeners) listener();
};

/** each stands in the line at once; the ones that turn out to be none are taken out again */
export const addPictures = (
  name: string,
  about: Omit<Draft, 'key' | 'pictures' | 'text'>,
  files: readonly File[],
) => {
  change(name, []);

  for (const file of files) {
    const refuse = (error: unknown) =>
      `${ file.name || 'that' } is not added: ${ (error as Error).message }`;
    const tell = (error: unknown) =>
      change(name, [ ...(refused.get(name) ?? []), refuse(error) ]);
    try {
      const picture = keepPicture(file);
      addPicture(name, about, picture.name);
      picture.kept.then(lookAgain, (error: unknown) => {
        // saved meanwhile, it is told there
        lookAgain();
        const draft = draftOf(name);
        if (!draft?.pictures?.includes(picture.name)) return;
        // the press has the words and this page the picture: the line only waits for them to land
        if (isPressed(draft.key)) return;
        takeOutPicture(name, picture.name);
        letFall(picture.name);
        tell(error);
      });
    } catch (error) {
      tell(error);
    }
  }
};

export const forgetRefusals = (name: string) => {
  if (refused.has(name)) change(name, []);
};

/** he is done with the line, and may not have seen what it lacks: that is told beside it */
export const tellRefusals = (name: string) => {
  for (const refusal of refused.get(name) ?? []) offerUndo(refusal);

  forgetRefusals(name);
};

export const useRefusals = (name: string) =>
  useSyncExternalStore(subscribe, () => refused.get(name) ?? NONE);

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const NONE: readonly string[] = [];
