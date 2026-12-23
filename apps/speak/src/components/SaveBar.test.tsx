import { useState } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import { SaveBar } from '@/components/SaveBar.tsx';

import { type ReadLine, type Week, weekOf } from '../../stats.ts';

const MONDAY = /^monday/u;

// thursday 3 Dec 2026, 16:00 in Kyiv
const NOW = Date.parse('2026-12-03T14:00:00Z');

// the bar drops «not read aloud» under 1000 wide
beforeEach(async () => {
  await page.viewport(1440, 900);
});

test('nothing moves in the bar at rest', async () => {
  vi.useFakeTimers();
  await renderBar(await weekOf(fixture(), OPTIONS));
  expect(document.getAnimations()).toEqual([]);
  vi.useRealTimers();
});

test('a hover opens on keyboard focus and closes on escape', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  const listened = document.querySelector<HTMLElement>('[data-fig=listened]');
  listened?.focus();
  await expect.poll(openPop).toContain('where the text came from');
  await userEvent.keyboard('{Escape}');
  await expect.poll(openPop).toBe('');
});

test('the strip opens the week with no day shown, a day shows under the pointer or the keyboard, fold and escape fold it', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  const screen = page.elementLocator(document.body);
  await userEvent.click(stripButton());
  await expect.poll(isOpen).toBe(true);
  expect(blockDay()).toBe('');

  await userEvent.hover(screen.getByRole('button', { name: MONDAY }));
  await expect.poll(blockDay).toBe('monday');
  await userEvent.hover(screen.getByRole('button', { name: 'fold' }));
  await expect.poll(blockDay).toBe('');

  screen.getByRole('button', { name: 'fold' }).element().focus();
  await userEvent.keyboard('{Tab}');
  // the week runs friday to thursday, so the first day after «fold» is friday
  await expect.poll(blockDay).toBe('friday');

  // the pointer on another day wins over the keyboard's, so one block shows
  await userEvent.hover(screen.getByRole('button', { name: MONDAY }));
  await expect.poll(blockDay).toBe('monday');
  expect(shownBlocks()).toHaveLength(1);

  await userEvent.click(screen.getByRole('button', { name: 'fold' }));
  await expect.poll(isOpen).toBe(false);

  await userEvent.click(stripButton());
  await expect.poll(isOpen).toBe(true);
  await userEvent.keyboard('{Escape}');
  await expect.poll(isOpen).toBe(false);
});

test('a refused save makes the strip step aside for its message', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS), 'rejected — fish speed');
  expect(document.querySelector('[data-week-strip]')).toBeNull();
  expect(document.querySelector('[data-fig=listened]')).not.toBeNull();
});

test('an unsaved edit and a refusal are read whole on a phone', async () => {
  await page.viewport(414, 900);
  const week = await weekOf(fixture(), OPTIONS);

  for (const [ refusal, count, words ] of [
    [ undefined, 1, 'unsaved' ],
    [ undefined, 12, '12 unsaved' ],
    [ 'fish speed is 5.2', 1, 'fish speed is 5.2' ],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop
    const screen = await renderBar(week, refusal, count);
    const message = document.querySelector('footer output') as HTMLElement;
    expect(message.textContent).toBe(words);
    expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
    // oxlint-disable-next-line no-await-in-loop
    await screen.unmount();
  }
});

test('an empty day reads «no reads» and unspoken reads stand in the muted ink', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  stripButton().focus();
  await expect.poll(openPop).toContain('this week, day by day');

  const rows = [
    ...document.querySelectorAll<HTMLElement>('[data-open] [data-day]'),
  ];
  const textOf = (date: string) =>
    rows.find((row) => row.dataset.day === date)?.textContent;
  expect(textOf('2026-11-28')).toBe('satno reads');
  expect(textOf('2026-11-29')).toBe('sunno reads3 unspoken');
  const unspoken = rows
    .find((row) => row.dataset.day === '2026-11-29')
    ?.querySelector<HTMLElement>('[data-unspoken]');
  expect(colourOf(unspoken)).toBe(mutedInk());

  await userEvent.click(stripButton());
  const column = document.querySelector(
    '[data-week-sheet] [data-day="2026-11-29"]',
  )?.parentElement;
  const sheetUnspoken = column?.querySelector<HTMLElement>('[data-unspoken]');
  expect(sheetUnspoken?.textContent).toBe('3 unspoken');
  expect(colourOf(sheetUnspoken)).toBe(mutedInk());
});

test('an escape typed in a field on the page stays the field’s, and a fold gives focus back to the strip', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  const screen = page.elementLocator(document.body);
  await userEvent.click(stripButton());
  await userEvent.click(
    screen.getByRole('textbox', { name: 'a field on the page' }),
  );
  await userEvent.keyboard('{Escape}');
  expect(isOpen()).toBe(true);

  await userEvent.click(screen.getByRole('button', { name: 'fold' }));
  await expect.poll(isOpen).toBe(false);
  expect(document.activeElement).toBe(stripButton());
});

test('the strip keeps seven days of the same width, an empty one flat', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  const bars = [ ...document.querySelectorAll('[data-week-strip] rect') ];
  expect(bars).toHaveLength(84);
  const saturday = bars.slice(12, 24).map((bar) => bar.getAttribute('height'));
  expect(new Set(saturday)).toEqual(new Set([ '2' ]));
});

test('the opened week draws one bar a read, its height its minutes, and an empty day flat', async () => {
  const short = line('2026-12-03T10:00:00Z', { secondsHeard: 60 });
  await renderBar(await weekOf(fixture(short), OPTIONS));
  await userEvent.click(stripButton());
  const plotOf = (date: string) =>
    document.querySelector(`[data-week-sheet] [data-day="${ date }"]`);
  const thursday = [ ...(plotOf('2026-12-03')?.querySelectorAll('i') ?? []) ];
  expect(thursday).toHaveLength(2);
  const [ long, brief ] = thursday.map(
    (bar) => bar.getBoundingClientRect().height,
  );
  expect(long).toBeGreaterThan(brief ?? 0);
  expect(plotOf('2026-11-28')?.querySelectorAll('i')).toHaveLength(0);
});

test('a week with no records file shows a flat strip and zeros, and logs no error', async () => {
  const error = vi.spyOn(console, 'error');
  await renderBar(await weekOf('', OPTIONS));
  const heights = [ ...document.querySelectorAll('[data-week-strip] rect') ].map(
    (bar) => bar.getAttribute('height'),
  );
  expect(new Set(heights)).toEqual(new Set([ '2' ]));
  expect(figures()).toEqual([
    '0 minlistened',
    '0 minsaved',
    'not read aloudnot counted yet',
  ]);
  expect(error).not.toHaveBeenCalled();
});

test('the cut reads «not counted yet» before the first counted day, never 0', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  await userEvent.hover(cutButton());
  await expect
    .poll(openPop)
    .toContain('not counted yetcounting starts at the next relaunch');

  await userEvent.click(stripButton());
  expect(sheetText()).toContain(
    'not read aloud in the last seven daysnot counted yetcounting starts at the next relaunch',
  );
});

test('a week on an older build reads «not counted yet» though a day before it counted, never 0', async () => {
  const before = line('2026-11-23T08:00:00Z', {
    charsCut: { paths: 34 },
    timesCut: { paths: 1 },
  });
  await renderBar(await weekOf(fixture(before), OPTIONS));
  expect(figures().at(-1)).toBe('not read aloudnot counted yet');
});

test('the strip says «this week» down to 1100; under 1000 «not read aloud» goes, under 800 «saved», under 600 all but «listened»', async () => {
  await renderBar(await weekOf(fixture(), OPTIONS));
  const isShown = (selector: string) => {
    const element = document.querySelector<HTMLElement>(selector);

    return element ? getComputedStyle(element).display !== 'none' : false;
  };
  const shown = async (width: number) => {
    await page.viewport(width, 900);

    return [ '[data-week-strip]', '[data-fig=saved]', '[data-fig=cut]' ].map(
      isShown,
    );
  };
  const stripWidth = () =>
    stripButton().querySelector('svg')?.getBoundingClientRect().width;
  expect(await shown(1200)).toEqual([ true, true, true ]);
  expect(stripWidth()).toBe(263);
  expect(await shown(1199)).toEqual([ true, true, true ]);
  expect(stripWidth()).toBe(150);
  expect(await shown(1100)).toEqual([ true, true, true ]);
  expect(stripButton().textContent).toBe('this week');
  expect(isShown('[data-week-strip] > span')).toBe(true);
  expect(await shown(1099)).toEqual([ true, true, true ]);
  expect(isShown('[data-week-strip] > span')).toBe(false);
  expect(await shown(1000)).toEqual([ true, true, true ]);
  expect(await shown(999)).toEqual([ true, true, false ]);
  expect(await shown(800)).toEqual([ true, true, false ]);
  expect(await shown(799)).toEqual([ true, false, false ]);
  expect(await shown(599)).toEqual([ false, false, false ]);
});

test('a page newer than its server stops only the week, and save stays', async () => {
  const week = await weekOf(fixture(), OPTIONS);
  const stale = {
    ...week,
    days: week.days.map(({ readMinutes: _readMinutes, ...day }) => day),
  } as unknown as Week;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await renderBar(stale);
  await userEvent.click(stripButton());
  await expect
    .poll(() => document.querySelector('footer')?.textContent)
    .toContain('the week stopped drawing');
  expect(isOpen()).toBe(false);
  // folded: the bar's own corners are round again
  expect(document.querySelector('footer')?.className).toContain(
    'rounded-[28px]',
  );
  expect(document.querySelector('footer button')?.textContent).toBe('save');
  vi.restoreAllMocks();
});

test('once a day counted, the cut names the day it counts from', async () => {
  const counted = line('2026-12-02T08:00:00Z', {
    charsCut: { paths: 34 },
    timesCut: { paths: 1 },
  });
  await renderBar(await weekOf(fixture(counted), OPTIONS));
  expect(figures().at(-1)).toBe('34not read aloud');
  await userEvent.hover(cutButton());
  await expect.poll(openPop).toContain('counted from 2 dec');

  await userEvent.click(stripButton());
  expect(sheetText()).toContain('not read aloud since 2 dec');

  // the week open, the bar's own hovers stay shut: the sheet already shows them
  await userEvent.hover(cutButton());
  await new Promise((done) => {
    setTimeout(done, 300);
  });
  expect(openPop()).toBe('');
});

const OPTIONS = {
  nameOf: (id: string) => id.split('.').at(-1) ?? id,
  now:    NOW,
  zone:   'Europe/Kyiv',
};

const line = (time: string, fields: Partial<ReadLine> = {}): ReadLine => ({
  app:          'com.anthropic.Claude',
  engines:      [ 'kokoro' ],
  outcome:      'finished',
  secondsHeard: 120,
  time,
  wordsHeard:   400,
  ...fields,
});

// five days of reads, saturday empty, sunday three reads no engine spoke
const fixture = (...more: ReadLine[]) =>
  [
    line('2026-11-27T09:00:00Z'),
    line('2026-11-29T09:00:00Z', unspoken),
    line('2026-11-29T10:00:00Z', unspoken),
    line('2026-11-29T11:00:00Z', unspoken),
    line('2026-11-30T09:00:00Z'),
    line('2026-12-01T09:00:00Z', { app: 'com.google.Chrome' }),
    line('2026-12-02T09:00:00Z'),
    line('2026-12-03T09:00:00Z', { secondsHeard: 600 }),
    ...more,
  ]
    .map((entry) => JSON.stringify(entry))
    .join('\n');

const unspoken: Partial<ReadLine> = {
  engines:      [],
  outcome:      'unspoken',
  secondsHeard: 0,
  wordsHeard:   0,
};

const Bar = (props: {
  count?:   number | undefined;
  refusal?: string | undefined;
  week:     Week;
}) => {
  const [ isOpen, setIsOpen ] = useState(false);

  return (
    <div className = 'flex min-h-[700px] flex-col'>
      <input aria-label = 'a field on the page' />
      { /* the page sets the bar at its foot, as App's shell does */ }
      <span className = 'flex-1' />
      <SaveBar
        count = { props.count ?? 0 }
        isWeekOpen = { isOpen }
        refusal = { props.refusal }
        week = { props.week }
        onReset = { () => undefined }
        onSave = { () => undefined }
        onWeek = { setIsOpen }
      />
    </div>
  );
};

const renderBar = (week: Week, refusal?: string, count?: number) =>
  render(<Bar count = { count } refusal = { refusal } week = { week } />);

const stripButton = () =>
  document.querySelector<HTMLElement>('[data-week-strip]') as HTMLElement;

// every open hover's text: the pointer a click left behind may hold another one open
const openPop = () =>
  [ ...document.querySelectorAll('[data-slot=tooltip-content][data-open]') ]
    .map((pop) => pop.textContent)
    .join(' | ');

const isOpen = () => document.querySelector('[data-week-sheet]') !== null;

// each day's block sits in the page, hidden while its day is off
const shownBlocks = () =>
  [ ...document.querySelectorAll<HTMLElement>('[data-day-block]') ].filter(
    (block) => block.checkVisibility(),
  );

const blockDay = () => shownBlocks()[ 0 ]?.querySelector('b')?.textContent ?? '';

const sheetText = () =>
  document.querySelector('[data-week-sheet]')?.textContent ?? '';

const figures = () =>
  [ ...document.querySelectorAll('[data-fig]') ].map((fig) => fig.textContent);

const colourOf = (element: Element | null | undefined) =>
  element ? getComputedStyle(element).color : 'none';

// the muted chrome ink as the stylesheet computes it
const mutedInk = () => {
  const probe = document.createElement('span');
  probe.className = 'text-pill-muted';
  document.body.append(probe);
  const colour = colourOf(probe);
  probe.remove();

  return colour;
};

const cutButton = () =>
  document.querySelector<HTMLElement>('[data-fig=cut]') as HTMLElement;
