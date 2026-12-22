import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';

import { VoicePicker } from '@/components/VoicePicker.tsx';

const OPTIONS: [string, string][] = [
  [ '', 'best installed' ],
  [ 'af_bella', 'Bella' ],
  [ 'af_nova', 'Nova' ],
  [ 'af_sky', 'Sky' ],
];
const TRIGGER = /^voice:/u;
const NOVA = /Nova/u;
const BELLA = /Bella/u;
const SKY = /Sky/u;

test('favourites sit on top of the open list', async () => {
  const screen = await render(<Picker favourites = { [ 'af_sky' ] } />);
  await screen.getByRole('button', { name: TRIGGER }).click();

  const names = screen
    .getByRole('option')
    .elements()
    .map((option) => option.getAttribute('data-voice'));
  expect(names).toEqual([ 'af_sky', '', 'af_bella', 'af_nova' ]);
});

test('the picked voice is ticked', async () => {
  const screen = await render(<Picker favourites = { [] } />);
  await screen.getByRole('button', { name: TRIGGER }).click();

  await expect
    .element(screen.getByRole('option', { name: NOVA }))
    .toHaveAttribute('data-checked', 'true');
  await expect
    .element(screen.getByRole('option', { name: BELLA }))
    .toHaveAttribute('data-checked', 'false');
});

test('the list opens on the set voice, and the arrows go on from it', async () => {
  const screen = await render(<Picker favourites = { [ 'af_sky' ] } />);
  await screen.getByRole('button', { name: TRIGGER }).click();

  await expect
    .element(screen.getByRole('option', { name: NOVA }))
    .toHaveAttribute('data-selected', 'true');
  await userEvent.keyboard('{ArrowUp}');
  await expect
    .element(screen.getByRole('option', { name: BELLA }))
    .toHaveAttribute('data-selected', 'true');
});

test('a set voice the favourites hide leaves the first row highlighted', async () => {
  const screen = await render(<Picker favourites = { [ 'af_sky' ] } />);
  const trigger = screen.getByRole('button', { name: TRIGGER });
  await trigger.click();
  await screen.getByRole('switch').click();
  await userEvent.keyboard('{Escape}');
  await expect.element(screen.getByRole('switch')).not.toBeInTheDocument();
  await trigger.click();

  await expect
    .element(screen.getByRole('option', { name: SKY }))
    .toHaveAttribute('data-selected', 'true');
});

test('shift enter hearts the highlighted voice', async () => {
  const onFavourite = vi.fn();
  const screen = await render(
    <Picker favourites = { [] } onFavourite = { onFavourite } />,
  );
  await screen.getByRole('button', { name: TRIGGER }).click();

  await userEvent.keyboard('Bella');
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}');

  expect(onFavourite).toHaveBeenCalledWith('af_bella', true);
});

test('tab reaches a ♡ and enter hearts it without picking', async () => {
  const onFavourite = vi.fn();
  const screen = await render(
    <Picker favourites = { [] } onFavourite = { onFavourite } />,
  );
  await screen.getByRole('button', { name: TRIGGER }).click();

  await userEvent.keyboard('Bella');
  await userEvent.tab();
  await expect
    .element(screen.getByRole('button', { name: 'favourite Bella' }))
    .toHaveFocus();
  await userEvent.keyboard('{Enter}');

  expect(onFavourite).toHaveBeenCalledWith('af_bella', true);
  await expect
    .element(screen.getByRole('option', { name: BELLA }))
    .toBeVisible();
});

// the picker as a card holds it: the pick comes back as its value
const Picker = (props: PickerProps) => {
  const [ value, setValue ] = useState('af_nova');

  return (
    <VoicePicker
      favourites = { props.favourites }
      label = 'voice'
      options = { OPTIONS }
      value = { value }
      onChange = { setValue }
      onFavourite = { props.onFavourite ?? (() => undefined) }
    />
  );
};

interface PickerProps {
  favourites:   string[];
  onFavourite?: (voice: string, isFavourite: boolean) => void;
}
