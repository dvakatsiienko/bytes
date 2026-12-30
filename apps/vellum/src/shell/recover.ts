import { blueprintPath } from '../../wire/index.ts';
import { isTaken, recoverDeleted } from '@/blueprint';
import { isTakenError } from '@/http';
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
    onTaken: (why?: string) => void;
  },
) => {
  const { folder, name, undoes } = one;
  if (isTaken(name)) {
    onTaken();

    return Promise.resolve();
  }

  return orSay(`${ name } stays deleted`, async () => {
    let back = name;
    try {
      // another tab may have given it another name since
      back = await recoverDeleted(folder ?? name, undoes);
    } catch (error) {
      // the name went to another one before this page heard of it, or to what no list shows
      if (!isTakenError(error)) throw error;
      onTaken(errorText(error));

      return;
    }
    sayBack(back, undoes, isTold);
    if (!isTyping()) onBack(back);
  });
};

export const sayBack = (name: string, undoes: string, isTold = true) => {
  endOfferAbout(undoes);
  if (isTold)
    offerUndo(backOf(name), undefined, {
      about: backOf(name),
      path:  blueprintPath(name),
    });
};

/** of the line that says so: it is true no more once that name goes again */
export const backOf = (name: string) => `${ name } is back`;

export const orSay = (stays: string, act: () => Promise<unknown>) =>
  act().then(
    () => {},
    (error: unknown) => offerUndo(`${ stays }: ${ errorText(error) }`),
  );
