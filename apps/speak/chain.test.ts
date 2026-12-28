import { expect, it } from 'vitest';

import { cardId, chainAfterDrag, isDropUndone } from './src/chain.ts';

const chain = [ 'kokoro', 'fish', 'system', 'elevenlabs' ];

// what dnd-kit hands a drag-over: the card held and the card under it, each with the place it stands in
const over = (source: string, target: string | null, held = {}) => {
  const card = (engine: string) => {
    const index = chain.indexOf(engine);

    return {
      group:        'en',
      id:           cardId('en', engine),
      index,
      initialGroup: 'en',
      initialIndex: index,
    };
  };

  return {
    operation: {
      canceled: false,
      source:   {
        ...card(source),
        manager: {
          dragOperation: { position: { current: { x: 0, y: 0 } }, shape: null },
        },
        ...held,
      },
      target: target === null ? null : card(target),
    },
    preventDefault: () => undefined,
  } as unknown as Parameters<typeof chainAfterDrag>[ 2 ];
};

it('a card over another takes its place', () => {
  expect(chainAfterDrag('en', chain, over('kokoro', 'system'))).toEqual([
    'fish',
    'system',
    'kokoro',
    'elevenlabs',
  ]);
});

it('a card dnd-kit already moved keeps that place', () => {
  expect(
    chainAfterDrag('en', chain, over('kokoro', 'kokoro', { index: 1 })),
  ).toEqual([ 'fish', 'kokoro', 'system', 'elevenlabs' ]);
});

it('a drag over nothing changes no chain', () => {
  expect(chainAfterDrag('en', chain, over('kokoro', null))).toEqual(chain);
});

it.each([
  // the pointer over the chain, a card under the held one, undone
  [ 'clear of the chain, over nothing', false, null, true ],
  [
    "beside the chain, the held card's edge over a card",
    false,
    'en:fish',
    false,
  ],
  [ 'over a card', true, 'en:system', false ],
  [ 'over nothing in the chain, a gap or the off cards', true, null, false ],
])('a drop %s', (_, isOverChain, target, isUndone) => {
  const operation = {
    activatorEvent: { type: 'pointerdown' },
    target:         target ? { id: target } : null,
  };
  expect(isDropUndone({ canceled: false, operation }, isOverChain)).toBe(
    isUndone,
  );
});

it('a cancel is undone wherever it comes', () => {
  const operation = { target: { id: 'en:kokoro' } };
  expect(isDropUndone({ canceled: true, operation }, true)).toBe(true);
});

it('a key drop stays, wherever the page scrolled under it', () => {
  const operation = { activatorEvent: { type: 'keydown' }, target: null };
  expect(isDropUndone({ canceled: false, operation }, false)).toBe(false);
});
