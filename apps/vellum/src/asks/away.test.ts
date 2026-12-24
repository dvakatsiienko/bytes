import { describe, expect, it } from 'vitest';

import type { AskView } from '../../wire/index.ts';
import { awayAfter, isSettled } from './away.ts';

const ask: AskView = {
  answer:   undefined,
  applied:  undefined,
  board:    'a.dc.html',
  id:       'ask-1',
  isMoved:  false,
  kind:     'pick',
  options:  [],
  question: 'which one?',
  stand:    'sent',
  state:    'answered',
};
const saidOnIt = (turn: 'agent' | 'dima') => ({
  ask: { id: 'ask-1', question: 'which one?', round: 2 },
  turn,
});

describe('isSettled', () => {
  it.each([
    [ 'sent', 'answered', true ],
    [ 'read', 'read', true ],
    [ 'applied', 'applied', true ],
    [ 'with him', 'cleared', false ],
    [ 'ready', 'answered', false ],
    [ 'taken back', 'open', false ],
    [ 'with him', 'open', false ],
  ] as const)('%s, %s: %s', (stand, state, is) => {
    expect(isSettled({ ...ask, stand, state }, [], 2)).toBe(is);
  });

  it('is not one whose pin is gone', () => {
    expect(isSettled({ ...ask, isMoved: true }, [], 2)).toBe(false);
  });

  it('is not one with an agent’s words that wait for him, until he answers', () => {
    expect(isSettled(ask, [ saidOnIt('dima') ], 2)).toBe(false);
    expect(isSettled(ask, [ saidOnIt('agent') ], 2)).toBe(true);
  });
});

describe('awayAfter', () => {
  const idsAfter = (
    before: { ids: string[]; isShown?: boolean },
    now: { isShown?: boolean; round?: number; settled: string[] },
  ) => [
    ...awayAfter(
      {
        hasLine: true,
        ids:     new Set(before.ids),
        isShown: before.isShown ?? false,
        round:   1,
      },
      {
        isShown: now.isShown ?? false,
        round:   now.round ?? 1,
        settled: new Set(now.settled),
      },
    ).ids,
  ];

  it('takes no ask away while he looks', () => {
    expect(idsAfter({ ids: [ 'a' ] }, { settled: [ 'a', 'b' ] })).toEqual([ 'a' ]);
  });

  it('puts no line over the list, and takes none away, until a new round', () => {
    const now = { isShown: true, round: 1, settled: new Set([ 'a' ]) };
    const none = { ...now, hasLine: false, ids: new Set<string>() };
    expect(awayAfter(none, now).hasLine).toBe(false);
    expect(awayAfter(none, { ...now, round: 2 }).hasLine).toBe(true);
    const some = { ...none, hasLine: true, ids: now.settled };
    expect(awayAfter(some, { ...now, settled: new Set() }).hasLine).toBe(true);
  });

  it('lets one go that is open again', () => {
    expect(idsAfter({ ids: [ 'a', 'b' ] }, { settled: [ 'b' ] })).toEqual([ 'b' ]);
  });

  it('takes them all with a new round, and with his press on «hide»', () => {
    const settled = [ 'a', 'b' ];
    expect(idsAfter({ ids: [ 'a' ] }, { round: 2, settled })).toEqual(settled);
    expect(idsAfter({ ids: [ 'a' ], isShown: true }, { settled })).toEqual(
      settled,
    );
  });
});
