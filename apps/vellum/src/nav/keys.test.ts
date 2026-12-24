import { expect, it } from 'vitest';

import { letterOf } from './keys.ts';

it('reads the same letter on a Ukrainian layout and with Caps Lock', () => {
  const typed = [
    { code: 'KeyC', key: 'c' },
    { code: 'KeyC', key: 'C' },
    { code: 'KeyC', key: 'с' },
    { code: 'KeyJ', key: 'о' },
    // on Dvorak the letter he sees wins over the place of the key
    { code: 'KeyI', key: 'c' },
    // on AZERTY this key with ⇧ is a sign
    { code: 'KeyM', key: '?' },
    { code: 'Enter', key: 'Enter' },
    { code: 'Digit1', key: '1' },
  ];
  expect(typed.map(letterOf)).toEqual([
    'c',
    'c',
    'c',
    'j',
    'c',
    '?',
    'Enter',
    '1',
  ]);
});
