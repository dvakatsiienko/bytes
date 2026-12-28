import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import live from '../fake-daemon.json';
import {
  type Answer,
  api,
  type Config,
  type EngineEntry,
  type Lang,
  type Saved,
  type Settings,
  type Status,
} from '@/api.ts';
import { App } from '@/App.tsx';

const DOWN = new Error('connect ENOENT control.sock');
const NOT_RUNNING = "x-speak isn't running";

beforeEach(async () => {
  await page.viewport(1440, 900);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.spyOn(api, 'stats').mockRejectedValue(new Error('no week here'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('down: the header says so and offers «start», and neither blinks while the page asks again', async () => {
  const daemon = stub({ isUp: false });
  const screen = await mount();
  const start = screen.getByRole('button', { name: 'start' });
  await expect.element(start).toBeVisible();

  const asked = daemon.status.mock.calls.length;
  let blinks = 0;
  const watch = new MutationObserver(() => {
    const words = document.body.textContent ?? '';
    if (!start.query() || !words.includes(NOT_RUNNING)) blinks += 1;
  });
  watch.observe(document.body, {
    characterData: true,
    childList:     true,
    subtree:       true,
  });
  await vi.advanceTimersByTimeAsync(20_000);
  watch.disconnect();

  expect(daemon.status.mock.calls.length).toBeGreaterThan(asked + 2);
  expect(blinks).toBe(0);
});

test('start refused: the header names why, and «start» stays', async () => {
  stub({ isUp: false });
  vi.spyOn(api, 'start').mockResolvedValue({ error: 'launchd: no such job' });
  const screen = await mount();
  await userEvent.click(screen.getByRole('button', { name: 'start' }));

  await expect.element(screen.getByText('launchd: no such job')).toBeVisible();
  await expect
    .element(screen.getByRole('button', { name: 'start' }))
    .toBeVisible();
});

test('start works: the word goes and the settings appear by themselves', async () => {
  const daemon = stub({ isUp: false });
  vi.spyOn(api, 'start').mockImplementation(async () => {
    daemon.isUp = true;

    return {};
  });
  const screen = await mount();
  const seen: string[] = [];
  const watch = new MutationObserver(() => {
    seen.push(document.body.textContent ?? '');
  });
  watch.observe(document.body, {
    characterData: true,
    childList:     true,
    subtree:       true,
  });
  await userEvent.click(screen.getByRole('button', { name: 'start' }));

  await expect
    .element(screen.getByRole('spinbutton', { name: 'kokoro speed' }))
    .toBeVisible();
  watch.disconnect();
  expect(document.body.textContent).not.toContain(NOT_RUNNING);
  expect(seen.filter((text) => text.includes(DOWN.message))).toEqual([]);
});

test('settings nobody can read are told, and appear once the file is mended', async () => {
  const daemon = stub({ isUp: true });
  daemon.config.mockRejectedValue(new Error('config.json: line 3 is no json'));
  const screen = await mount();
  await expect
    .element(screen.getByText('config.json: line 3 is no json'))
    .toBeVisible();

  daemon.config.mockResolvedValue(settingsAt(1));
  await vi.advanceTimersByTimeAsync(6000);
  await expect
    .element(screen.getByRole('spinbutton', { name: 'kokoro speed' }))
    .toBeVisible();
});

test('a change from outside shows with no reload, and an edit under way keeps what he typed', async () => {
  const daemon = stub({ isUp: true });
  const screen = await mount();
  const speed = screen.getByRole('spinbutton', { name: 'kokoro speed' });
  await expect.element(speed).toHaveValue('1.00');

  daemon.config.mockResolvedValue(settingsAt(1.4));
  await vi.advanceTimersByTimeAsync(6000);
  await expect.element(speed).toHaveValue('1.40');

  await userEvent.tripleClick(speed);
  await userEvent.keyboard('2');
  daemon.config.mockResolvedValue(settingsAt(1.7));
  await vi.advanceTimersByTimeAsync(6000);
  expect((speed.element() as HTMLInputElement).value).toMatch(/^2/u);
  await expect.element(screen.getByText('unsaved')).toBeVisible();
});

test('an edit taken back by hand leaves nothing unsaved, and the page follows the file again', async () => {
  const daemon = stub({ isUp: true });
  const screen = await mount();
  const speed = screen.getByRole('spinbutton', { name: 'kokoro speed' });
  await expect.element(speed).toHaveValue('1.00');
  await userEvent.click(speed);
  await userEvent.keyboard('{ArrowUp}{ArrowDown}');
  await userEvent.tab();

  daemon.config.mockResolvedValue(settingsAt(1.4));
  await vi.advanceTimersByTimeAsync(6000);
  await expect.element(speed).toHaveValue('1.40');
});

test('an edit taken back while its save is on the way stays an edit', async () => {
  stub({ isUp: true });
  let answer: (saved: Saved) => void = () => undefined;
  vi.spyOn(api, 'save').mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const screen = await mount();
  const speed = screen.getByRole('spinbutton', { name: 'kokoro speed' });
  await userEvent.tripleClick(speed);
  await userEvent.keyboard('2{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'save' }));
  await userEvent.tripleClick(speed);
  await userEvent.keyboard('1{Enter}');
  answer({ ...settingsAt(2), was: settingsAt(1).version });

  await expect.element(screen.getByText('unsaved')).toBeVisible();
  await expect.element(speed).toHaveValue('1.00');
});

test('a refused save over an edit taken back leaves no edit, and the page follows the file again', async () => {
  const daemon = stub({ isUp: true });
  let answer: (refused: Answer<Saved>) => void = () => undefined;
  vi.spyOn(api, 'save').mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const screen = await mount();
  const speed = screen.getByRole('spinbutton', { name: 'kokoro speed' });
  await userEvent.tripleClick(speed);
  await userEvent.keyboard('2{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'save' }));
  await userEvent.tripleClick(speed);
  await userEvent.keyboard('1{Enter}');
  await userEvent.tab();
  answer({ error: 'the settings changed since' });

  daemon.config.mockResolvedValue(settingsAt(1.4));
  await vi.advanceTimersByTimeAsync(6000);
  await expect.element(speed).toHaveValue('1.40');
});

test('browser back in the middle of a drag: neither language gets an order from it', async () => {
  vi.useRealTimers();
  stub({ isUp: true });
  const at = location.pathname;
  const goTo = (path: string) => {
    history.replaceState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  };
  // without the copy dnd-kit puts where the held card came from
  const orderOf = (lang: Lang) =>
    [ ...document.querySelectorAll(`#col-${ lang } ol [data-engine]`) ]
      .filter((card) => !card.closest('[data-dnd-placeholder]'))
      .map((card) => card.getAttribute('data-engine'));
  const held = () => document.querySelector('[data-dnd-dragging]');
  const { en, uk } = settingsAt(1).config.chain;
  onTestFinished(() => goTo(at));

  const screen = await mount();
  await expect.poll(() => orderOf('en')).toEqual(en);
  // its card stands in both languages, so the drag goes on under the other page
  const handle = screen.getByRole('button', { name: /^drag .*mac/iu });
  (handle.element() as HTMLElement).focus();
  await userEvent.keyboard(' ');
  await expect.poll(held).not.toBeNull();
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(() => orderOf('en')).not.toEqual(en);

  goTo('/uk');
  await expect.poll(() => orderOf('uk')).toEqual(uk);
  await userEvent.keyboard('{ArrowUp}');
  await userEvent.keyboard(' ');
  await expect.poll(held).toBeNull();
  expect(orderOf('uk')).toEqual(uk);

  goTo('/');
  await expect.poll(() => orderOf('en')).toEqual(en);
});

const mount = () => {
  // as main.tsx's: one retry, so a poll that fails takes a second to say so
  const client = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
  });

  return render(
    <QueryClientProvider client = { client }>
      <App />
    </QueryClientProvider>,
  );
};

const settingsAt = (speed: number): Settings => {
  const config = structuredClone(live.config) as Config;
  config.engines.kokoro = { ...config.engines.kokoro, speed };

  return { config, version: `at ${ speed }` };
};

/** the daemon as the page asks it; down, each ask fails */
const stub = (state: { isUp: boolean }) => {
  const answer =
    <T,>(value: T) =>
    async () => {
      if (!daemon.isUp) throw DOWN;

      return value;
    };
  const daemon = {
    config: vi.spyOn(api, 'config'),
    isUp:   state.isUp,
    status: vi.spyOn(api, 'status'),
  };
  daemon.config.mockImplementation(answer(settingsAt(1)));
  daemon.status.mockImplementation(answer(live.status as Status));
  vi.spyOn(api, 'voices').mockImplementation(
    answer(live.voices.engines as EngineEntry[]),
  );

  return daemon;
};
