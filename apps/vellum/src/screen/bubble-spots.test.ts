import { expect, it } from 'vitest';

import type { CommentView, ScreenView } from '../../wire/index.ts';
import { bubbleSpots } from './bubble-spots.ts';

it('leaves no bubble under one of the next screen, far out', () => {
  const zoom = 0.05;
  const screens = [ 0, 1500 ].map((x) => ({
    file: `${ x }.html`,
    h:    900,
    w:    1440,
    x,
    y:    0,
  })) as unknown as ScreenView[];
  const comments = Array.from({ length: 8 }, (_, number) => ({
    number,
    screen: number < 5 ? '0.html' : '1500.html',
  })) as unknown as CommentView[];
  const boxOf = (number: number) => ({
    h:      40,
    radius: 0,
    w:      40,
    x:      number < 5 ? 1390 : 0,
    y:      20,
  });
  const boxes = new Map(
    screens.map(({ file }) => [
      file,
      new Map(comments.map(({ number }) => [ number, boxOf(number) ])),
    ]),
  );
  const spots = bubbleSpots({ boxes, comments, screens, size: 26, zoom });
  const inWindow = comments.map(({ number, screen }) => {
    const { aside, corner } = spots.get(number)!;
    const { x = 0 } = screens.find(({ file }) => file === screen) ?? {};

    return [ (x + corner.x) * zoom + aside.x, corner.y * zoom + aside.y ];
  });

  for (const [ at, one ] of inWindow.entries())
    for (const other of inWindow.slice(at + 1))
      expect(
        Math.hypot(one[ 0 ]! - other[ 0 ]!, one[ 1 ]! - other[ 1 ]!),
      ).toBeGreaterThanOrEqual(26);
});
