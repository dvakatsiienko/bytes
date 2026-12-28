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

  it('goes round a screen that lies between, and is quiet on its own screen alone', () => {
    const between = { h: 500, w: 400, x: 500, y: 150 };
    const { clear, end, quiet } = leaderTo({ ...given, screens: [ between ] });
    expect(end).toEqual({ x: 380, y: 400 });
    expect(quiet).toBe('M400 400L380 400');
    expect(clear).not.toBe('');
  });

  it('comes down a gap that opens onto the spot', () => {
    const { quiet } = leaderTo({
      ...given,
      screens: [
        { h: 346, w: 270, x: 626, y: 330 },
        { h: 346, w: 234, x: 929, y: 330 },
      ],
      gap:   1038,
      sheet: { h: 303, w: 395, x: 649, y: 696 },
      spot:  { h: 140, w: 244, x: 704, y: 775 },
      start: { x: 1064, y: 202 },
    });
    // on its own screen alone
    expect(quiet).toMatch(/^M9\d\d(?:\.\d+)? 696L\S+ 775$/u);
  });

  it('goes over a screen that leaves no room', () => {
    const wall = { h: 1200, w: 400, x: 500, y: -100 };
    const { end, quiet } = leaderTo({ ...given, screens: [ wall ] });
    expect(end).toEqual({ x: 380, y: 400 });
    expect(quiet).toContain('M900 ');
  });

  it('points to a spot out of sight from the edge it lies behind', () => {
    const { arrow, end } = leaderTo({
      ...given,
      screens: [],
      sheet:   { ...given.sheet, y: -900 },
      spot:    { ...given.spot, y: -720 },
    });
    expect(end).toEqual({ x: 330, y: 12 });
    expect(arrow?.angle).toBeCloseTo(-Math.PI / 2);
  });
});
