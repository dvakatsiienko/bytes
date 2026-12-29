import { blueprintPath } from '../../wire/index.ts';
import { giveBackDeleted } from '@/blueprint';
import { errorText } from '@/shell/section';
import { isTyping } from '@/shell/take-focus.ts';
import { endOfferAbout, offerUndo } from '@/undo';

/** a deleted drawing as it was; what stops it has a line of its own, for the place he pressed may be gone, and so has its coming back where he pressed out of its sight */
export const giveBack = (
  name: string,
  undoes: string,
  onBack: () => void,
  isTold = false,
) =>
  orSay(`${ name } stays deleted`, async () => {
    await giveBackDeleted(name, undoes);
    endOfferAbout(undoes);
    if (isTold)
      offerUndo(`${ name } is back`, undefined, { path: blueprintPath(name) });
    if (!isTyping()) onBack();
  });

export const orSay = (stays: string, act: () => Promise<unknown>) =>
  act().then(
    () => {},
    (error: unknown) => offerUndo(`${ stays }: ${ errorText(error) }`),
  );
