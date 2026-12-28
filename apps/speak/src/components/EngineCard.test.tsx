import type { ComponentProps } from 'react';
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';

import { EngineCard } from '@/components/EngineCard.tsx';

import type { EngineEntry } from '@/api.ts';

const SPEECHIFY: EngineEntry = {
  id:        'speechify',
  label:     'Speechify',
  languages: [ 'en' ],
  voices:    [],
};
const VOICES: [string, string][] = [
  [ 'harper', 'Harper' ],
  [ 'geffen', 'Geffen' ],
  // the daemon's own id for the mac's default voice
  [ '', 'Spoken Content voice (Siri)' ],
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

test('the big card draws a colour mark as it ships, a mono one in white', async () => {
  const markStyle = () => {
    const mark = document.querySelector('[data-field] > span') as HTMLElement;

    return getComputedStyle(mark);
  };
  const screen = await render(<Card />);
  expect(markStyle().maskImage).toContain('url(');
  expect(markStyle().backgroundColor).toBe('rgb(255, 255, 255)');

  await screen.rerender(
    <Card engine = {{ ...SPEECHIFY, id: 'system', label: 'macOS voice' }} />,
  );
  expect(markStyle().maskImage).toBe('none');
  expect(markStyle().backgroundImage).toContain('url(');
});

test('an engine out of quota locks both its ▶, on its line and in its controls', async () => {
  const screen = await render(
    <Card look = 'rest' status = {{ state: 'no quota' }} />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'controls' }));
  const locks = screen
    .getByRole('button', {
      name: 'preview speechify: out of quota: nothing to preview',
    })
    .elements();

  expect(locks).toHaveLength(2);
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

test('the Siri voice shows its heart greyed, not supported yet', async () => {
  const screen = await render(<Card />);
  await screen.getByRole('button', { name: VOICE_BOX }).click();

  const heart = screen.getByRole('img', {
    name: 'favourite Spoken Content voice (Siri): not supported yet',
  });
  await expect.element(heart).toBeVisible();
  await heart.hover();
  await expect
    .element(document.querySelector<HTMLElement>('[data-hint][data-open]'))
    .toHaveTextContent('not supported yet');
  expect(
    screen
      .getByRole('button', { name: 'favourite Spoken Content voice (Siri)' })
      .query(),
  ).toBeNull();
});

test('a setting moved back to its default, never saved, is no edit', async () => {
  const onSettings = vi.fn();
  const screen = await render(
    <Card settings = {{ speed: 1.5 }} onSettings = { onSettings } />,
  );
  await userEvent.tripleClick(
    screen.getByRole('spinbutton', { name: 'speechify speed' }),
  );
  await userEvent.keyboard('1');

  expect(onSettings).toHaveBeenLastCalledWith({ speed: undefined });
});

test("a card with no key asks for it in the wave's place and keeps its height", async () => {
  const screen = await render(
    <Card look = 'light' status = {{ state: 'no key' }} />,
  );
  const card = screen.container.querySelector('[data-engine]') as HTMLElement;
  const closed = card.getBoundingClientRect().height;
  await expect
    .element(
      screen.getByRole('button', {
        name: 'preview speechify: no api key: nothing to preview',
      }),
    )
    .toHaveAttribute('aria-disabled', 'true');

  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  const field = screen.getByLabelText('speechify api key').element();

  expect(field).toHaveAttribute('type', 'password');
  expect(document.activeElement).toBe(field);
  expect(card.getBoundingClientRect().height).toBe(closed);
});

test('a key typed and saved is sent once, then the field closes empty', async () => {
  const onKey = vi.fn(async () => undefined);
  const screen = await render(
    <Card look = 'light' status = {{ state: 'no key' }} onKey = { onKey } />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  await userEvent.keyboard('sk-123{Enter}');

  expect(onKey).toHaveBeenCalledExactlyOnceWith('sk-123');
  await expect
    .element(screen.getByRole('button', { name: 'set key' }))
    .toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  await expect
    .element(screen.getByLabelText('speechify api key'))
    .toHaveValue('');
});

test('a key the daemon refuses keeps the field open', async () => {
  const screen = await render(
    <Card
      look = 'light'
      status = {{ state: 'no key' }}
      onKey = { async () => 'the keychain did not take the key' }
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  await userEvent.keyboard('sk-123{Enter}');

  await expect
    .element(screen.getByLabelText('speechify api key'))
    .toBeVisible();
});

test.each([
  [
    'cancel',
    () =>
      userEvent.click(
        document.querySelector('form button[type=button]') as HTMLElement,
      ),
  ],
  [ 'escape', () => userEvent.keyboard('{Escape}') ],
])('%s sends no key and empties the field', async (_, leave) => {
  const onKey = vi.fn(async () => undefined);
  const screen = await render(
    <Card look = 'light' status = {{ state: 'no key' }} onKey = { onKey } />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  await userEvent.keyboard('sk-123');
  await leave();

  expect(onKey).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'set key' }));
  await expect
    .element(screen.getByLabelText('speechify api key'))
    .toHaveValue('');
});

test('the drag handle leads the rail, its full width and 44 px tall', async () => {
  const screen = await render(<Card look = 'light' rank = { 1 } />);
  const handle = screen
    .getByRole('button', { name: 'drag speechify to reorder' })
    .element()
    .getBoundingClientRect();
  const up = screen
    .getByRole('button', { name: 'move speechify up' })
    .element()
    .getBoundingClientRect();

  expect(handle.height).toBeGreaterThanOrEqual(44);
  expect(handle.width).toBeGreaterThanOrEqual(32);
  expect(handle.bottom).toBeLessThanOrEqual(up.top);
});

test('↑ and ↓ sit at the rail’s foot, the handle at its top', async () => {
  const screen = await render(<Card look = 'light' rank = { 1 } />);
  const handle = screen
    .getByRole('button', { name: 'drag speechify to reorder' })
    .element();
  const down = screen
    .getByRole('button', { name: 'move speechify down' })
    .element()
    .getBoundingClientRect();
  const rail = handle.closest('div')?.getBoundingClientRect();

  expect(
    handle.getBoundingClientRect().top - (rail?.top ?? 0),
  ).toBeLessThanOrEqual(8);
  expect((rail?.bottom ?? 0) - down.bottom).toBeLessThanOrEqual(8);
});

test('a press in the drag handle’s corner lands on the handle', async () => {
  const screen = await render(<Card look = 'light' rank = { 1 } />);
  const handle = screen
    .getByRole('button', { name: 'drag speechify to reorder' })
    .element();
  const box = handle.getBoundingClientRect();
  const corner = document.elementFromPoint(box.left + 1, box.top + 1);

  expect(handle.contains(corner)).toBe(true);
});

test('■ keeps its place whether a preview plays or not', async () => {
  const screen = await render(<Card look = 'light' status = {{ state: 'live' }} />);
  const stop = screen.getByRole('button', { name: STOP });
  const wave = () =>
    document.querySelector('.text-wave')?.getBoundingClientRect().left;
  const before = wave();

  await expect.element(stop).toHaveAttribute('aria-disabled', 'true');
  await screen.rerender(
    <Card look = 'light' playState = 'playing' status = {{ state: 'live' }} />,
  );
  await expect.element(stop).toHaveAttribute('aria-disabled', 'false');
  expect(wave()).toBe(before);
});

test('a setting’s word, its slider and its box share one centre line', async () => {
  const screen = await render(<Card look = 'light' status = {{ state: 'live' }} />);
  const middle = (element: Element | null | undefined) => {
    const box = element?.getBoundingClientRect();

    return box ? Math.round(box.top + box.height / 2) : Number.NaN;
  };

  for (const slider of document.querySelectorAll('[data-slot=slider]')) {
    const row = slider.parentElement;
    const track = middle(slider.querySelector('[data-slot=slider-track]'));
    // the word itself: the «i» button that holds it
    expect(middle(row?.querySelector('span button'))).toBe(track);
    expect(middle(row?.querySelector('input:not([type=range])'))).toBe(track);
  }
  expect(screen.container.querySelectorAll('[data-slot=slider]').length).toBe(
    1,
  );
});

// ■'s name, with or without why it rests
const STOP = /^stop speechify/u;
const noop = () => undefined;

const Card = (props: Partial<ComponentProps<typeof EngineCard>>) => {
  return (
    <ul>
      <EngineCard
        isLast
        engine = { SPEECHIFY }
        isDown = { false }
        lang = 'en'
        look = 'lead'
        rank = { 0 }
        saved = {{}}
        settings = {{}}
        voice = 'harper'
        voiceOptions = { VOICES }
        onFavourite = { noop }
        onKey = { async () => undefined }
        onLeave = { noop }
        onMove = { noop }
        onPause = { noop }
        onPreview = { noop }
        onSettings = { noop }
        onStop = { noop }
        onVoice = { noop }
        { ...props }
      />
    </ul>
  );
};
