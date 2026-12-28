import { createTurns } from '../turns.ts';

/**
 * Every write reads the log first and decides from it; two at once would both
 * see the round open. So they run one after another, dima's and the designer's alike.
 */
export const inTurn = createTurns();
