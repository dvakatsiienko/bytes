import { expect, it } from 'vitest';

import type { Address } from '../../wire/index.ts';
import { spokenName } from './spoken.ts';

const called = (kind: string, label = '') =>
  spokenName({
    kind,
    label,
    path: { name: 'chart card' },
    text: '',
  } as unknown as Address);

it('calls what is drawn on a page a picture, by its html tag', () => {
  expect(called('canvas', 'Sales')).toBe('Sales picture in chart card');
  expect(called('canvas')).toBe('picture in chart card');
});
