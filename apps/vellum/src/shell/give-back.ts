import { giveBackDeleted } from '@/blueprint';
import { errorText } from '@/shell/section';
import { endOfferAbout, offerUndo } from '@/undo';

/** a deleted drawing as it was; what stops it has a line of its own, for the place he pressed may be gone */
export const giveBack = (name: string, undoes: string, onBack: () => void) =>
  orSay(`${ name } stays deleted`, async () => {
    await giveBackDeleted(name, undoes);
    endOfferAbout(undoes);
    onBack();
  });

export const orSay = (stays: string, act: () => Promise<unknown>) =>
  act().then(
    () => {},
    (error: unknown) => offerUndo(`${ stays }: ${ errorText(error) }`),
  );
