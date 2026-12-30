import { describe, expect, it } from 'vitest';

import { stepDecision } from './decision-order.ts';

describe('stepDecision', () => {
  const decisions = [
    { id: 'ask-1', state: 'answered' },
    { id: 'ask-2', state: 'open' },
    { id: 'ask-3', state: 'open' },
  ] as const;

  it('starts at the first open decision', () => {
    expect(stepDecision(decisions, undefined, 1)).toBe('ask-2');
  });

  it('wraps past the last decision', () => {
    expect(stepDecision(decisions, 'ask-3', 1)).toBe('ask-1');
  });
});
