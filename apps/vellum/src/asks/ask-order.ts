import type { AskView, DesignView } from '../../wire/index.ts';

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
export const openCountOf = (
  asks: readonly Pick<AskView, 'isMoved' | 'state'>[],
) => asks.filter((ask) => ask.state === 'open' && !ask.isMoved).length;

/** with no ask open no tick will take them along, so the comments he left since are his to send */
export const looseCommentsOf = ({
  asks,
  unsentComments,
}: Pick<DesignView, 'asks' | 'unsentComments'>) =>
  openCountOf(asks) === 0 ? unsentComments : 0;

/** no answer goes here: its pin is gone, or its round is cleared */
export const isLocked = (ask: AskView) =>
  ask.isMoved || ask.state === 'cleared';

/** an option picked, one the designer took away since included, or «you decide» */
export const hasChoice = (ask: AskView) =>
  ask.answer !== undefined &&
  (ask.answer.picked !== null || ask.answer.youDecide);

/** the designer has his answer, and he picked another one since: nothing of that goes before its tick */
export const isRepicked = ({ answer, stand, told }: AskView) =>
  stand === 'taken back' &&
  answer !== undefined &&
  (answer.picked !== null || answer.youDecide) &&
  !(answer.picked === told?.pick && answer.youDecide === told?.youDecide);

/** ticked with a note and no option: the note is the answer, and it lights «you decide» */
export const isOwnAnswer = (ask: AskView) =>
  ask.state !== 'open' &&
  !hasChoice(ask) &&
  (ask.answer?.notes ?? []).length > 0;

/** ticked, and handed over since */
export const isSent = ({ stand }: AskView) =>
  stand === 'sent' || stand === 'read' || stand === 'applied';

/** with this ask ticked no other is open, so its tick sends the round; words half typed under another hold it back */
export const isLastOpen = (
  asks: readonly AskView[],
  ask: AskView,
  hasDraft: (other: AskView) => boolean,
) =>
  asks.every(
    (other) =>
      other.id === ask.id ||
      isLocked(other) ||
      (other.state !== 'open' && !hasDraft(other)),
  );
