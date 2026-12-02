import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { RangeBox, RangeReport } from '@/components/MsSetting.tsx';
import { SaveBar } from '@/components/SaveBar.tsx';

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

test('a refused number stays flagged after a blur, names itself in the bar, and esc takes it back', async () => {
  const onOut = vi.fn();
  const screen = await render(
    <RangeReport value={{ onOut, resets: 0 }}>
      <Gain held={[]} />
    </RangeReport>,
  );
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('5.2');
  await userEvent.tab();

  await expect.element(box).toHaveAttribute('aria-invalid', 'true');
  await expect.element(box).toHaveValue('5.2');
  expect(onOut).toHaveBeenLastCalledWith(
    'gain',
    'gain is 5.2, the range is 0 to 4',
  );

  await userEvent.click(box);
  await userEvent.keyboard('{Escape}');
  await expect.element(box).not.toHaveAttribute('aria-invalid');
  expect(onOut).toHaveBeenLastCalledWith('gain', undefined);
});

test('the bar names a refused number and keeps save off', async () => {
  const screen = await render(
    <SaveBar
      count={2}
      onReset={() => undefined}
      onSave={() => undefined}
      out='fish gain is 5.2, the range is 0 to 4'
    />,
  );

  await expect
    .element(screen.getByRole('status'))
    .toHaveTextContent('fish gain is 5.2, the range is 0 to 4');
  await expect
    .element(screen.getByRole('button', { name: 'save' }))
    .toBeDisabled();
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
