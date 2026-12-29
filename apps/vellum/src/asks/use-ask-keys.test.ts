import { beforeAll, expect, it, vi } from 'vitest';

import type { AskView } from '../../wire/index.ts';
import { LISTED } from '../keys/listed.ts';
import { takeAskKey } from './use-ask-keys.ts';

const went = vi.hoisted(() => vi.fn<(path: string) => void>());
// the whole of it wants a window
vi.mock('@/nav', async () => ({
  ...(await vi.importActual('../nav/keys.ts')),
  navigate: went,
}));

beforeAll(() => {
  for (const name of [
    'Element',
    'HTMLAnchorElement',
    'HTMLButtonElement',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLTextAreaElement',
  ])
    vi.stubGlobal(name, class {});
});

/** what the page answers with an ask open, by the drawing's table: `src/keys/who-takes.ts` */
const OF_THE_PAGE = [ 'c', 'esc', 'p' ];

it('«?» says each key the asks answer, and no other', () => {
  const asks = [ 'ask-1', 'ask-2', 'ask-3' ].map(
    (id) => ({ id, options: [], state: 'open' }) as unknown as AskView,
  );
  const answers = (key: string, metaKey: boolean) => {
    const does = vi.fn<() => void>();
    went.mockClear();
    const press = { code: '', key, metaKey, preventDefault() {}, target: null };
    takeAskKey(press as unknown as KeyboardEvent, {
      active:   asks[ 1 ],
      asks,
      hasWords: () => false,
      design:   'design',
      pick:     does,
      settled:  { hasLine: true, hidden: new Set(), toggle: does } as never,
      tick:     does,
    });

    return does.mock.calls.length + went.mock.calls.length > 0;
  };
  const keys = [
    'Enter',
    'Escape',
    'Tab',
    ...Array.from({ length: 94 }, (_, at) => String.fromCodePoint(33 + at)),
  ].filter((key) => key.length > 1 || key === key.toLowerCase());
  const answered = [ false, true ].flatMap((metaKey) =>
    keys
      .filter((key) => answers(key, metaKey))
      .map((key) => (metaKey ? '⌘ ' : '') + key.replace('Enter', '⏎')),
  );
  const listed = LISTED.asks
    .flatMap(({ rows }) => rows.map(([ press ]) => press))
    .flatMap((press) =>
      press === '1–9' ? [ ...'123456789' ] : [ press as string ],
    )
    .filter((press) => !OF_THE_PAGE.includes(press));
  expect(answered.toSorted()).toEqual(listed.toSorted());
});
