import { describe, expect, it } from 'vitest';

import { stepAsk } from './ask-order.ts';

describe('stepAsk', () => {
  const asks = [
    { id: 'ask-1', state: 'answered' },
    { id: 'ask-2', state: 'open' },
    { id: 'ask-3', state: 'open' },
  ] as const;

  it('starts at the first open ask', () => {
    expect(stepAsk(asks, undefined, 1)).toBe('ask-2');
  });

  it('wraps past the last ask', () => {
    expect(stepAsk(asks, 'ask-3', 1)).toBe('ask-1');
  });
});
