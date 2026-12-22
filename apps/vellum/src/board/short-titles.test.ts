import { expect, it } from 'vitest';

import { shortTitles } from './short-titles.ts';

it('drops what a title shares, and never leaves two boards one name', () => {
  expect(
    shortTitles([
      'T1 merge · admin · night',
      'T1 merge · admin · 900',
      'T1 merge · admin',
      'T1 merge · phone · night',
      'T1 merge · phone · 900 · open',
      'badge',
      'T2 — list — day',
      'T2 — page',
    ]),
  ).toEqual([
    'T1 merge · admin · night',
    '900',
    'admin',
    'T1 merge · phone · night',
    '900 · open',
    'badge',
    'list — day',
    'page',
  ]);
});
