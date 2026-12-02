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
  const openHint = () =>
    document.querySelector<HTMLElement>('[data-hint][data-open]');
  expect(openHint()).toBeNull();

  const tab = screen.getByRole('link', { name: UK_TAB });
  // home, english, then українська
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  expect(document.activeElement).toBe(tab.element());

  await expect.poll(() => openHint()?.textContent).toBe('unsaved edits');
  expect(openHint()?.getBoundingClientRect().height).toBe(24);
});

/* Helpers */
// its name carries the unsaved state, spoken
const UK_TAB = /^українська\s*,\s*unsaved edits$/u;

const noop = () => undefined;
