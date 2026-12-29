import type { AskView } from '../../wire/index.ts';

/** the list as he sees it: the one that is open is always in it */
export const shownAsks = <Ask extends Pick<AskView, 'id'>>(
  asks: readonly Ask[],
  hidden: ReadonlySet<string>,
  openId: string | undefined,
) => asks.filter(({ id }) => id === openId || !hidden.has(id));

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

/** the next one that waits for him, after this one and round again; none when nothing else does */
export const nextOpenAsk = (
  asks: readonly Pick<AskView, 'id' | 'isMoved' | 'state'>[],
  currentId?: string,
) => {
  const at = asks.findIndex((ask) => ask.id === currentId) + 1;

  return [ ...asks.slice(at), ...asks.slice(0, at) ].find(
    (ask) => ask.id !== currentId && ask.state === 'open' && !ask.isMoved,
  )?.id;
};

/** a locked moved ask is not dima's to answer, so it is left out */
export const isOpenToHim = (ask: Pick<AskView, 'isMoved' | 'state'>) =>
  ask.state === 'open' && !ask.isMoved;
export const openCountOf = (
  asks: readonly Pick<AskView, 'isMoved' | 'state'>[],
) => asks.filter(isOpenToHim).length;

/** no answer goes here: its pin is gone, or its round is cleared */
export const isLocked = (ask: AskView) =>
  ask.isMoved || ask.state === 'cleared';

/** an option picked, one the designer took away since included, or «you decide» */
export const hasChoice = (ask: AskView) =>
  ask.answer !== undefined &&
  (ask.answer.picked !== null || ask.answer.youDecide);

/** ticked with a note and no option: the note is the answer, and it lights «you decide» */
export const isOwnAnswer = (ask: AskView) =>
  ask.state !== 'open' &&
  !hasChoice(ask) &&
  (ask.answer?.notes ?? []).length > 0;

/** the designer has read it, and may have built it */
export const isRead = ({ stand }: AskView) =>
  stand === 'read' || stand === 'applied';

/** in a call, or read already: another call has nothing to add */
export const isHandedOver = (ask: AskView) =>
  ask.stand === 'sent' || isRead(ask);

/** ticked: the designer reads it at its next pause, called or not */
export const isSent = (ask: AskView) =>
  ask.stand === 'ready' || isHandedOver(ask);
