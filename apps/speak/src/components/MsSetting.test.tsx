import { expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { RangeBox } from '@/components/MsSetting.tsx';

const BUDGET = { maximum: 3000, minimum: 100 };

test('a number typed in range becomes the setting', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <RangeBox label='budget' limit={BUDGET} onChange={onChange} value={500} />,
  );
  await userEvent.tripleClick(screen.getByRole('spinbutton'));
  await userEvent.keyboard('900');

  expect(onChange).toHaveBeenLastCalledWith(900);
});

test('a number out of range never reaches the setting', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <RangeBox label='budget' limit={BUDGET} onChange={onChange} value={500} />,
  );
  await userEvent.tripleClick(screen.getByRole('spinbutton'));
  await userEvent.keyboard('90000');
  await userEvent.tab();

  expect(onChange.mock.calls.map(([value]) => value)).toEqual([900]);
});
