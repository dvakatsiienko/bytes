import { blueprintPath } from '../../wire/index.ts';
import { isTaken, recoverDeleted } from '@/blueprint';
import { errorText } from '@/shell/section';
import { isTyping } from '@/shell/take-focus.ts';
import { endOfferAbout, offerUndo } from '@/undo';

/** a deleted drawing as it was; what stops it has a line of its own, for the place he pressed may be gone, and so has its coming back where he pressed out of its sight */
export const recover = (
  one: { folder?: string; name: string; undoes: string },
  {
    isTold = false,
    onBack,
    onTaken,
  }: {
    isTold?: boolean;
    onBack:  (name: string) => void;
    /** a live one has its name, so he gives this one another */
    onTaken: () => void;
  },
) => {
  const { folder, name, undoes } = one;
  if (isTaken(name)) {
    onTaken();

    return Promise.resolve();
  }

  return orSay(`${ name } stays deleted`, async () => {
    try {
      await recoverDeleted(folder ?? name, undoes);
    } catch (error) {
      // the list is read again by now: the name went to another one before this page heard of it
      if (!isTaken(name)) throw error;
      onTaken();

      return;
    }
    sayBack(name, undoes, isTold);
    if (!isTyping()) onBack(name);
  });
};

export const sayBack = (name: string, undoes: string, isTold = true) => {
  endOfferAbout(undoes);
  if (isTold)
    offerUndo(`${ name } is back`, undefined, { path: blueprintPath(name) });
};

export const orSay = (stays: string, act: () => Promise<unknown>) =>
  act().then(
    () => {},
    (error: unknown) => offerUndo(`${ stays }: ${ errorText(error) }`),
  );
