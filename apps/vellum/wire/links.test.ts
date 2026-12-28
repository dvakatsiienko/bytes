import { describe, expect, it } from 'vitest';

import {
  askPath,
  canvasHome,
  canvasPath,
  commentPath,
  commentsPath,
  parseRoute,
  screenPath,
} from './links.ts';

describe('parseRoute', () => {
  it('reads an ask path', () => {
    expect(parseRoute('/speak/ask/12')).toEqual({
      ask:    'ask-12',
      design: 'speak',
      kind:   'ask',
    });
  });

  it('reads a screen path', () => {
    expect(parseRoute('/speak/screen/admin-900')).toEqual({
      screen: 'admin-900',
      design: 'speak',
      kind:   'screen',
    });
  });

  it('reads anything else as the overview', () => {
    expect(parseRoute('/speak/ask/two')).toEqual({
      design: 'speak',
      kind:   'overview',
    });
  });
});

describe('the canvases', () => {
  it('have a place of their own beside the designs', () => {
    expect(
      [
        '/canvas',
        canvasPath('map'),
        canvasPath('map', 'b4'),
        commentsPath(canvasHome('map')),
        commentPath(canvasHome('map'), 5),
        '/speak',
      ].map(parseRoute),
    ).toEqual([
      { kind: 'canvases' },
      { canvas: 'map', kind: 'canvas', part: undefined },
      { canvas: 'map', kind: 'canvas', part: 'b4' },
      { canvas: 'map', kind: 'canvas comments' },
      { canvas: 'map', comment: 5, kind: 'canvas comments' },
      { design: 'speak', kind: 'overview' },
    ]);
  });
});

describe('the paths', () => {
  it('give an ask its number', () => {
    expect(askPath('speak', 'ask-3')).toBe('/speak/ask/3');
  });

  it('read back what they write for a screen', () => {
    expect(
      parseRoute(screenPath('my design', 'T1 merge · admin')),
    ).toMatchObject({
      screen: 'T1 merge · admin',
      design: 'my design',
    });
  });
});
