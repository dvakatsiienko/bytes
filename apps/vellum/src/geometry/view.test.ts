import { describe, expect, it } from 'vitest';

import {
  frameElement,
  frameRect,
  isFarTrip,
  revealRect,
  spreadPoints,
  wheelView,
} from './view.ts';

const wheel = {
  ctrlKey:   false,
  deltaMode: 0,
  deltaX:    0,
  deltaY:    0,
  metaKey:   false,
  pointX:    300,
  pointY:    200,
};

describe('isFarTrip', () => {
  const size = { h: 900, w: 1000 };
  const at = (x: number, scale = 1) => ({ scale, x: -x * scale, y: 0 });
  it.each([
    [ 'a window’s width at most', at(0), at(1000), false ],
    [ 'more than that', at(0), at(1001), true ],
    [
      'far on the canvas, near in a small window',
      at(0, 0.1),
      at(9000, 0.1),
      false,
    ],
  ])('%s', (_, from, to, isFar) => {
    expect(isFarTrip(from, to, size)).toBe(isFar);
  });
  it('counts what a zoom on the way would show', () => {
    const far = { scale: 1, x: 500 - 9000, y: 450 };
    expect(isFarTrip({ scale: 0.05, x: 500, y: 450 }, far, size)).toBe(true);
  });
});

describe('frameRect', () => {
  it('centres the rect in the viewport with the pad on its tighter side', () => {
    const view = frameRect(
      { h: 900, w: 1440, x: 100, y: 50 },
      { h: 600, w: 1000 },
      50,
    );
    expect(view.scale).toBeCloseTo((600 - 100) / 900);
    expect(view.x + (100 + 720) * view.scale).toBeCloseTo(500);
    expect(view.y + (50 + 450) * view.scale).toBeCloseTo(300);
  });
});

describe('frameRect on a surface narrower than its pad', () => {
  it('keeps the zoom positive', () => {
    expect(
      frameRect({ h: 900, w: 1440, x: 0, y: 0 }, { h: 800, w: 10 }, 48).scale,
    ).toBeGreaterThan(0);
  });
});

describe('frameElement', () => {
  const screen = { h: 900, w: 1440, x: 2000, y: 0 };
  const button = { h: 40, w: 120, x: 2030, y: 830 };
  const viewport = { h: 900, w: 1000 };
  const seenAt = ({
    scale,
    x,
    y,
  }: {
    scale: number;
    x:     number;
    y:     number;
  }) => ({
    bottom: y + (button.y + button.h) * scale,
    left:   x + button.x * scale,
  });

  it('shows a small one at life size, with the screen around it', () => {
    const view = frameElement(button, screen, undefined, viewport);
    expect(view).toEqual({ scale: 1, x: 160 - 2000, y: 900 - 160 - 900 });
  });

  it('leaves his zoom alone when it is in sight, and not when something lies over it', () => {
    const view = { scale: 0.6, x: -1190, y: 200 };
    const map = { h: 150, w: 220, x: 0, y: 740 };
    expect(frameElement(button, screen, view, viewport)).toBeNull();
    const low = { ...view, y: 270 };
    expect(frameElement(button, screen, low, viewport)).toBeNull();
    const next = frameElement(button, screen, low, viewport, [ map ]);
    expect(next?.scale).toBe(0.6);
    expect(seenAt(next ?? low).bottom).toBeLessThan(map.y);
  });

  it.each([
    [
      'near the top of its screen, on a phone',
      { h: 40, w: 120, x: 2030, y: 10 },
    ],
    [ 'as high as the free room', { h: 140, w: 300, x: 2030, y: 0 }],
  ])('comes to rest below the head: %s', (_, element) => {
    const phone = { h: 236, w: 390 };
    const head = { h: 48, w: 366, x: 12, y: 12 };
    const view = frameElement(element, screen, undefined, phone, [ head ]);
    const top = (view?.y ?? 0) + element.y * (view?.scale ?? 1);
    expect(top).toBeGreaterThanOrEqual(60);
    expect(top + element.h * (view?.scale ?? 1)).toBeLessThanOrEqual(236);
    expect(
      frameElement(element, screen, view ?? undefined, phone, [ head ]),
    ).toBeNull();
  });

  it('comes nearer from a zoom nobody can read at', () => {
    expect(
      frameElement(button, screen, { scale: 0.1, x: 0, y: 0 }, viewport)?.scale,
    ).toBe(1);
  });
});

describe('wheelView', () => {
  it('keeps the point under the pointer still on a pinch', () => {
    const view = { scale: 0.5, x: 40, y: -20 };
    const next = wheelView(view, { ...wheel, ctrlKey: true, deltaY: -30 });
    const before = (wheel.pointX - view.x) / view.scale;
    const after = (wheel.pointX - next.x) / next.scale;
    expect(after).toBeCloseTo(before);
    expect(next.scale).toBeGreaterThan(view.scale);
  });

  it('returns the exact scale after an equal pinch back', () => {
    const view = { scale: 0.37, x: 0, y: 0 };
    const there = wheelView(view, { ...wheel, ctrlKey: true, deltaY: 40 });
    expect(
      wheelView(there, { ...wheel, ctrlKey: true, deltaY: -40 }).scale,
    ).toBeCloseTo(0.37, 10);
  });

  it('pans on a plain scroll', () => {
    expect(
      wheelView({ scale: 1, x: 0, y: 0 }, { ...wheel, deltaX: 10, deltaY: 30 }),
    ).toEqual({ scale: 1, x: -10, y: -30 });
  });
});

describe('revealRect', () => {
  const viewport = { h: 800, w: 1000 };

  it('leaves a screen already in the window where it is', () => {
    expect(
      revealRect(
        { h: 100, w: 100, x: 100, y: 100 },
        { scale: 1, x: 0, y: 0 },
        viewport,
        20,
      ),
    ).toBeNull();
  });

  it('pans a screen half past the right edge just far enough to show it whole', () => {
    const view = revealRect(
      { h: 100, w: 200, x: 900, y: 100 },
      { scale: 1, x: 0, y: 0 },
      viewport,
      20,
    );
    expect(view).toEqual({ scale: 1, x: -120, y: 0 });
  });

  it('leaves no mark under another, and the first of them on its spot', () => {
    const crowd = [
      ...Array.from({ length: 30 }, () => ({ x: 0, y: 0 })),
      ...Array.from({ length: 20 }, (_, index) => ({ x: index * 7, y: 3 })),
    ];
    const spots = spreadPoints(crowd, 28);
    expect(spots).toHaveLength(crowd.length);
    expect(spots[ 0 ]).toEqual({ x: 0, y: 0 });

    for (const [ index, one ] of spots.entries())
      for (const other of spots.slice(index + 1))
        expect(
          Math.hypot(one.x - other.x, one.y - other.y),
        ).toBeGreaterThanOrEqual(28);
  });

  it('frames a screen too big for the screen at this zoom', () => {
    const view = revealRect(
      { h: 2000, w: 2000, x: 0, y: 0 },
      { scale: 1, x: 0, y: 0 },
      viewport,
      20,
    );
    expect(view?.scale).toBeCloseTo(760 / 2000);
  });
});
