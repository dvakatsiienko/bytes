import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, expect, it, vi } from 'vitest';

import { openAwake } from './awake.ts';
import { openPictures } from './pictures.ts';

/** what the hidden browser is told; `shot` runs in place of a picture */
const browser = vi.hoisted(() => ({
  shot: (_path: string): void => {},
}));
vi.mock('../browser.ts', () => ({
  browse: async (_session: string, [ what, path = '' ]: string[]) => {
    if (what === 'screenshot') browser.shot(path);
  },
}));

const root = mkdtempSync(join(tmpdir(), 'vellum-pictures-'));
afterAll(() => rmSync(root, { force: true, recursive: true }));
afterEach(() => vi.restoreAllMocks());

it.each([
  [ 'before its turn', true ],
  [ 'while it is taken', false ],
])(
  'a picture of a drawing that went %s makes no folder anew',
  async (_says, isBefore) => {
    const base = mkdtempSync(join(root, 'one-'));
    const store = join(base, 'store');
    mkdirSync(store);
    writeFileSync(join(base, 'main.dc.html'), '');
    const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
    const goes = () => renameSync(store, join(base, 'archive'));
    browser.shot = (path) => {
      writeFileSync(path, 'png');
      if (!isBefore) goes();
    };
    const pictures = openPictures(openAwake(''));
    const looked = pictures.inView(join(store, 'screens'), 'speak/main', {
      onNew:  () => {},
      origin: 'http://localhost',
      screen: {
        design: 'speak',
        dir:    base,
        file:   'main.dc.html',
        h:      100,
        title:  '',
        w:      100,
      },
      theme: 'dark',
    });
    if (isBefore) goes();
    await looked;
    await vi.waitFor(() => expect(failed).toHaveBeenCalled());
    pictures.stop();
    expect(existsSync(store)).toBe(false);
    expect(readdirSync(base)).toContain('archive');
  },
);
