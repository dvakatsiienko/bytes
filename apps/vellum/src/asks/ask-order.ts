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

/** no answer goes here: its pin is gone, or its round is cleared */
export const isLocked = (ask: AskView) =>
  ask.isMoved || ask.state === 'cleared';
