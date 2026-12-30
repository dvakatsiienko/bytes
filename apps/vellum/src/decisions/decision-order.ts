import type { DecisionView } from '../../wire/index.ts';

/** the list as he sees it: the one that is open is always in it */
export const shownDecisions = <Decision extends Pick<DecisionView, 'id'>>(
  decisions: readonly Decision[],
  hidden: ReadonlySet<string>,
  openId: string | undefined,
) => decisions.filter(({ id }) => id === openId || !hidden.has(id));

/** `j` / `k`: the next or previous decision, wrapping; from no decision, the first open one */
export const stepDecision = (
  decisions: readonly Pick<DecisionView, 'id' | 'state'>[],
  currentId: string | undefined,
  direction: 1 | -1,
) => {
  const index = decisions.findIndex((decision) => decision.id === currentId);
  if (index === -1)
    return (
      decisions.find((decision) => decision.state === 'open') ?? decisions[ 0 ]
    )?.id;

  return decisions[ (index + direction + decisions.length) % decisions.length ]
    ?.id;
};

/** the next one that waits for him, after this one and round again; none when nothing else does */
export const nextOpenDecision = (
  decisions: readonly Pick<DecisionView, 'id' | 'isMoved' | 'state'>[],
  currentId?: string,
) => {
  const at = decisions.findIndex((decision) => decision.id === currentId) + 1;

  return [ ...decisions.slice(at), ...decisions.slice(0, at) ].find(
    (decision) =>
      decision.id !== currentId &&
      decision.state === 'open' &&
      !decision.isMoved,
  )?.id;
};

/** a locked moved decision is not dima's to answer, so it is left out */
export const isOpenToHim = (
  decision: Pick<DecisionView, 'isMoved' | 'state'>,
) => decision.state === 'open' && !decision.isMoved;
export const openCountOf = (
  decisions: readonly Pick<DecisionView, 'isMoved' | 'state'>[],
) => decisions.filter(isOpenToHim).length;

/** no answer goes here: its pin is gone, or its round is cleared */
export const isLocked = (decision: DecisionView) =>
  decision.isMoved || decision.state === 'cleared';

/** an option picked, one the designer took away since included, or «you decide» */
export const hasChoice = (decision: DecisionView) =>
  decision.answer !== undefined &&
  (decision.answer.picked !== null || decision.answer.youDecide);

/** ticked with a note and no option: the note is the answer, and it lights «you decide» */
export const isOwnAnswer = (decision: DecisionView) =>
  decision.state !== 'open' &&
  !hasChoice(decision) &&
  (decision.answer?.notes ?? []).length > 0;

/** the designer has read it, and may have built it */
export const isRead = ({ stand }: DecisionView) =>
  stand === 'read' || stand === 'applied';

/** in a call, or read already: another call has nothing to add */
export const isHandedOver = (decision: DecisionView) =>
  decision.stand === 'sent' || isRead(decision);

/** ticked: the designer reads it at its next pause, called or not */
export const isSent = (decision: DecisionView) =>
  decision.stand === 'ready' || isHandedOver(decision);
