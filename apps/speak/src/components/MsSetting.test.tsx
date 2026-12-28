import { act, useState } from 'react';
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';

import { MsSetting, RangeBox, RangeReport } from '@/components/MsSetting.tsx';
import { SaveBar } from '@/components/SaveBar.tsx';
import { SettingSlider } from '@/components/SettingSlider.tsx';

const BUDGET = { maximum: 3000, minimum: 100 };

test('a number typed in range becomes the setting', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <RangeBox label = 'budget' limit = { BUDGET } value = { 500 } onChange = { onChange } />,
  );
  await userEvent.tripleClick(screen.getByRole('spinbutton'));
  await userEvent.keyboard('900');

  expect(onChange).toHaveBeenLastCalledWith(900);
});

test('a number out of range never reaches the setting', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <RangeBox label = 'budget' limit = { BUDGET } value = { 500 } onChange = { onChange } />,
  );
  await userEvent.tripleClick(screen.getByRole('spinbutton'));
  await userEvent.keyboard('90000');
  await userEvent.tab();

  expect(onChange).not.toHaveBeenCalledWith(9000);
  expect(onChange).not.toHaveBeenCalledWith(90_000);
});

test('a number passed on the way to one out of range is taken back', async () => {
  const held: number[] = [];
  const screen = await render(<Speed held = { held } />);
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
    <RangeReport value = {{ onOut, resets: 0 }}>
      <Speed held = { [] } />
    </RangeReport>,
  );
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('5.2');
  await userEvent.tab();

  await expect.element(box).toHaveAttribute('aria-invalid', 'true');
  await expect.element(box).toHaveValue('5.2');
  expect(onOut).toHaveBeenLastCalledWith(
    'speed',
    'speed is 5.2, the range is 0 to 4',
  );

  await userEvent.click(box);
  await userEvent.keyboard('{Escape}');
  await expect.element(box).not.toHaveAttribute('aria-invalid');
  expect(onOut).toHaveBeenLastCalledWith('speed', undefined);
});

test('a change of the file under a half-typed number keeps the typing, and is never written back over', async () => {
  const onChange = vi.fn();
  const boxAt = (value: number) => (
    <RangeBox
      label = 'budget'
      limit = { BUDGET }
      value = { value }
      was = { value }
      onChange = { onChange }
    />
  );
  const screen = await render(boxAt(500));
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('9');
  await screen.rerender(boxAt(700));
  await expect.element(box).toHaveValue('9');

  await userEvent.keyboard('{Backspace}8');
  await expect.element(box).toHaveAttribute('aria-invalid', 'true');
  expect(onChange).not.toHaveBeenCalled();

  await userEvent.keyboard('{Escape}');
  await expect.element(box).toHaveValue('700');
  expect(onChange).not.toHaveBeenCalledWith(500);
});

test('letters in a box go at its blur, back to what the file holds by then', async () => {
  const onChange = vi.fn();
  const boxAt = (value: number) => (
    <RangeBox
      label = 'budget'
      limit = { BUDGET }
      value = { value }
      was = { value }
      onChange = { onChange }
    />
  );
  const screen = await render(boxAt(500));
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('x');
  await screen.rerender(boxAt(700));
  await userEvent.tab();

  await expect.element(box).toHaveValue('700');
  expect(onChange).not.toHaveBeenCalled();
});

test('the bar names a refused number and keeps save off', async () => {
  const screen = await render(
    <SaveBar
      count = { 2 }
      isWeekOpen = { false }
      out = 'fish speed is 5.2, the range is 0 to 4'
      onReset = { () => undefined }
      onSave = { () => undefined }
      onWeek = { () => undefined }
    />,
  );

  await expect
    .element(screen.getByRole('status'))
    .toHaveTextContent('fish speed is 5.2, the range is 0 to 4');
  await expect
    .element(screen.getByRole('button', { name: 'save' }))
    .toBeDisabled();
});

test('a refusal ends when the slider moves the setting, when the box leaves, and on a reset', async () => {
  const onOut = vi.fn();
  const screen = await render(
    <RangeReport value = {{ onOut, resets: 0 }}>
      <Budget />
    </RangeReport>,
  );
  const box = screen.getByRole('spinbutton');
  await userEvent.tripleClick(box);
  await userEvent.keyboard('9000');
  await userEvent.tab();
  await expect.element(box).toHaveAttribute('aria-invalid', 'true');

  (screen.getByRole('slider').element() as HTMLElement).focus();
  await userEvent.keyboard('{ArrowRight}');
  await expect.element(box).not.toHaveAttribute('aria-invalid');
  expect(onOut).toHaveBeenLastCalledWith('budget in ms', undefined);

  await userEvent.tripleClick(box);
  await userEvent.keyboard('9000');
  await screen.rerender(
    <RangeReport value = {{ onOut, resets: 1 }}>
      <Budget />
    </RangeReport>,
  );
  await expect.element(box).not.toHaveAttribute('aria-invalid');

  await userEvent.tripleClick(box);
  await userEvent.keyboard('9000');
  onOut.mockClear();
  await screen.rerender(<RangeReport value = {{ onOut, resets: 1 }} />);
  expect(onOut).toHaveBeenCalledWith('budget in ms', undefined);
});

test('the word, the slider and the box share one centre line', async () => {
  const screen = await render(<Budget />);
  const middle = (element: Element | null) => {
    const box = element?.getBoundingClientRect();

    return box ? Math.round(box.top + box.height / 2) : Number.NaN;
  };
  const track = middle(
    screen.container.querySelector('[data-slot=slider-track]'),
  );

  expect(middle(screen.container.querySelector('span'))).toBe(track);
  expect(middle(screen.getByRole('spinbutton').element())).toBe(track);
});

test('a dragged thumb stays under the pointer, from the value it had', async () => {
  const held: number[] = [];
  const screen = await render(<SpeedSlider held = { held } />);
  const thumb = screen.container.querySelector('[data-slot=slider-thumb]')!;
  const centre = () => {
    const box = thumb.getBoundingClientRect();

    return box.left + box.width / 2;
  };
  const start = centre();
  const point = (type: string, x: number) =>
    act(() =>
      thumb.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: x,
        }),
      ),
    );
  await point('pointerdown', start);
  const offList: number[] = [];

  for (let moved = 1; moved <= 12; moved++) {
    await point('pointermove', start + moved);
    offList.push(Math.abs(centre() - start - moved));
  }
  await point('pointerup', start + 12);

  expect(Math.max(...offList)).toBeLessThan(1);
  // the setting itself moved in its own steps alone
  expect(new Set(held)).toEqual(new Set([ 2.6, 2.7, 2.8 ]));
});

// the budget's slider and box, holding their own value
const Budget = () => {
  const [ value, setValue ] = useState(500);

  return (
    <MsSetting
      info = 'the budget'
      label = 'budget'
      limit = { BUDGET }
      value = { value }
      onChange = { setValue }
    />
  );
};

// a speed as a card draws it, slider and box
const SpeedSlider = (props: { held: number[] }) => {
  const [ value, setValue ] = useState(2.6);
  props.held.push(value);
  const shared = {
    limit:    { maximum: 4, minimum: 0 },
    onChange: setValue,
    step:     0.1,
    value,
  };

  return (
    <div className = 'flex w-[350px] gap-2'>
      <SettingSlider { ...shared } className = 'flex-1' name = 'speed' />
      <RangeBox { ...shared } decimals = { 1 } label = 'speed' was = { 2.6 } />
    </div>
  );
};

// a speed box that holds its own value, as a card does; every value it held lands in `held`
const Speed = (props: { held: number[] }) => {
  const [ value, setValue ] = useState(1);
  props.held.push(value);

  return (
    <RangeBox
      decimals = { 1 }
      label = 'speed'
      limit = {{ maximum: 4, minimum: 0 }}
      step = { 0.1 }
      value = { value }
      onChange = { setValue }
    />
  );
};
