import { expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { Info } from '@/components/Info.tsx';

test('a focus a mouse click moved shows no explanation', async () => {
  const screen = await render(
    <>
      <button type='button'>open</button>
      <Info text='how long the pill takes to fade' />
    </>,
  );
  await page.getByRole('button', { name: 'open' }).click();
  screen.getByRole('button', { name: INFO }).element().focus();

  await expect
    .element(screen.getByRole('tooltip', { includeHidden: true }))
    .not.toBeVisible();
});

test('a keyboard focus shows the explanation', async () => {
  const screen = await render(<Info text='how long the pill takes to fade' />);
  await userEvent.tab();

  await expect
    .element(screen.getByRole('tooltip'))
    .toHaveTextContent('how long the pill takes to fade');
});

/* Helpers */
const INFO = /^how long the pill takes to fade$/u;
