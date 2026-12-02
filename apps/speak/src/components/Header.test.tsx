import { expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { Header } from '@/components/Header.tsx';

test('a tab with unsaved edits says so when the keyboard lands on it', async () => {
  const screen = await render(
    <Header
      edited={['uk']}
      lang='en'
      onLang={noop}
      onStop={noop}
      settings={null}
    />,
  );
  const hint = screen.getByRole('tooltip', { includeHidden: true });
  await expect.element(hint).not.toBeVisible();

  const tab = screen.getByRole('link', { name: 'українська' });
  // home, english, then українська
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  expect(document.activeElement).toBe(tab.element());

  await expect.element(hint).toBeVisible();
  await expect.element(hint).toHaveTextContent('unsaved edits');
  await expect.element(tab).toHaveAccessibleDescription('unsaved edits');
  expect(hint.element().getBoundingClientRect().height).toBe(24);
});

/* Helpers */
const noop = () => undefined;
