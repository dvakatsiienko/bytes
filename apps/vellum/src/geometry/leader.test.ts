import { describe, expect, it } from 'vitest';

import { leaderTo } from './leader.ts';

describe('leaderTo', () => {
  const given = {
    gap:    1000,
    others: [],
    sheet:  { h: 400, w: 300, x: 100, y: 200 },
    spot:   { h: 40, w: 100, x: 280, y: 380 },
    start:  { x: 1020, y: 300 },
    view:   { h: 900, w: 1440 },
  };

  it('goes round a board that lies between, and is quiet on its own board alone', () => {
    const between = { h: 500, w: 400, x: 500, y: 150 };
    const { clear, end, quiet } = leaderTo({ ...given, boards: [ between ] });
    expect(end).toEqual({ x: 380, y: 400 });
    expect(quiet).toBe('M400 400L380 400');
    expect(clear).not.toBe('');
  });

  it('goes over a board that leaves no room', () => {
    const wall = { h: 1200, w: 400, x: 500, y: -100 };
    const { end, quiet } = leaderTo({ ...given, boards: [ wall ] });
    expect(end).toEqual({ x: 380, y: 400 });
    expect(quiet).toContain('M900 ');
  });

  it('points to a spot out of sight from the edge it lies behind', () => {
    const { arrow, end } = leaderTo({
      ...given,
      boards: [],
      sheet:  { ...given.sheet, y: -900 },
      spot:   { ...given.spot, y: -720 },
    });
    expect(end).toEqual({ x: 330, y: 12 });
    expect(arrow?.angle).toBeCloseTo(-Math.PI / 2);
  });
});
