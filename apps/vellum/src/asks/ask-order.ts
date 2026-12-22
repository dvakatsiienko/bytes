import type { AskView } from '../../wire/index.ts';

/** `j` / `k`: the next or previous ask, wrapping; from no ask, the first open one */
export const stepAsk = (
  asks: readonly Pick<AskView, 'id' | 'state'>[],
  currentId: string | undefined,
  direction: 1 | -1,
) => {
  const index = asks.findIndex((ask) => ask.id === currentId);
  if (index === -1)
    return (asks.find((ask) => ask.state === 'open') ?? asks[ 0 ])?.id;

  return asks[ (index + direction + asks.length) % asks.length ]?.id;
};

/** a locked moved ask is not dima's to answer, so it is left out */
export const openCountOf = (
  asks: readonly Pick<AskView, 'isMoved' | 'state'>[],
) => asks.filter((ask) => ask.state === 'open' && !ask.isMoved).length;

/** a held key repeats, and a focused button takes each repeat as a press */
export const ignoreRepeat = (event: {
  preventDefault: () => void;
  repeat:         boolean;
}) => {
  if (event.repeat) event.preventDefault();
};

/** no answer goes here: its pin is gone, or its round is cleared */
export const isLocked = (ask: AskView) =>
  ask.isMoved || ask.state === 'cleared';

/** an option picked, one the designer took away since included, or «you decide» */
export const hasChoice = (ask: AskView) =>
  ask.answer !== undefined &&
  (ask.answer.picked !== null || ask.answer.youDecide);

export const hasNotes = (ask: AskView) => (ask.answer?.notes.length ?? 0) > 0;

/** ticked, and handed over since */
export const isSent = (ask: AskView) => ask.state !== 'open' && !ask.isStaged;

/** with this ask ticked no other is open, so its tick sends the round; words half typed under another hold it back, a tick on its way does not */
export const isLastOpen = (
  asks: readonly AskView[],
  ask: AskView,
  hasDraft: (other: AskView) => boolean,
  isTicking: (other: AskView) => boolean,
) =>
  asks.every(
    (other) =>
      other.id === ask.id ||
      isLocked(other) ||
      ((other.state !== 'open' || isTicking(other)) && !hasDraft(other)),
  );
