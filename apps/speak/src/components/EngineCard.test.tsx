import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';

import { EngineCard } from '@/components/EngineCard.tsx';

import type { EngineEntry } from '@/api.ts';

const SPEECHIFY: EngineEntry = {
  id: 'speechify',
  label: 'Speechify',
  languages: ['en'],
  voices: [],
};
const VOICES: [string, string][] = [
  ['harper', 'Harper'],
  ['geffen', 'Geffen'],
  ['siri', 'Spoken Content voice (Siri)'],
];
const VOICE_BOX = /^speechify voice for en:/u;

test('the big card names its engine and its fact line', async () => {
  const screen = await render(<Card />);

  await expect
    .element(screen.getByRole('heading', { name: 'speechify' }))
    .toBeVisible();
  await expect
    .element(screen.getByText('500k characters a month'))
    .toBeVisible();
});

test('the big card’s voice box opens the floating list, unclipped by its card', async () => {
  const screen = await render(<Card />);
  await screen.getByRole('button', { name: VOICE_BOX }).click();

  const list = screen.getByRole('dialog', { name: 'speechify voice for en' });
  const card = document
    .querySelector('[data-look=lead]')
    ?.getBoundingClientRect();
  const box = list.element().getBoundingClientRect();
  expect(box.bottom).toBeGreaterThan(card?.bottom ?? Number.POSITIVE_INFINITY);
  const filter = list.getByText('only ♥ favourites').element();
  const search = list.getByPlaceholder('find a voice').element();
  // the filter heads the list, above its search
  expect(filter.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    search.getBoundingClientRect().top,
  );
});

test('the Siri voice takes a heart like any voice', async () => {
  const screen = await render(<Card />);
  await screen.getByRole('button', { name: VOICE_BOX }).click();

  await expect
    .element(
      screen.getByRole('button', {
        name: 'favourite Spoken Content voice (Siri)',
      }),
    )
    .toBeVisible();
});

/* Helpers */
const noop = () => undefined;

const Card = () => {
  return (
    <ul>
      <EngineCard
        engine={SPEECHIFY}
        isDown={false}
        isLast
        lang='en'
        look='lead'
        onFavourite={noop}
        onLeave={noop}
        onMove={noop}
        onPause={noop}
        onPreview={noop}
        onSettings={noop}
        onStop={noop}
        onVoice={noop}
        rank={0}
        saved={{}}
        settings={{}}
        voice='harper'
        voiceOptions={VOICES}
      />
    </ul>
  );
};
