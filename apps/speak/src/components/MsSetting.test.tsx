import { useState } from 'react';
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

  expect(onChange).not.toHaveBeenCalledWith(9000);
  expect(onChange).not.toHaveBeenCalledWith(90_000);
});

test('a number passed on the way to one out of range is taken back', async () => {
  const held: number[] = [];
  const screen = await render(<Gain held={held} />);
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('2.');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('5.2');

  await expect.element(box).toHaveAttribute('aria-invalid', 'true');
  expect(held).toContain(2);
  expect(held.at(-1)).toBe(1);
});

/* Helpers */
// a gain box that holds its own value, as a card does; every value it held lands in `held`
const Gain = (props: { held: number[] }) => {
  const [value, setValue] = useState(1);
  props.held.push(value);
  return (
    <RangeBox
      decimals={1}
      label='gain'
      limit={{ maximum: 4, minimum: 0 }}
      onChange={setValue}
      step={0.1}
      value={value}
    />
  );
};
