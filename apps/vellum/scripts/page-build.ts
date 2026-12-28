import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';

import { appDir, pageCode } from '../server/place.ts';
import { IN_SCREEN } from '../wire/index.ts';

/**
 * Builds the page beside `dist/` and swaps it in whole, so an open page never
 * meets half a build. `--if-stale` leaves a page that matches the source alone.
 */

const dist = join(appDir, 'dist');
const stamp = join(dist, '.code');
const code = pageCode();
if (
  process.argv.includes('--if-stale') &&
  existsSync(stamp) &&
  readFileSync(stamp, 'utf8') === code
)
  process.exit(0);

const temp = join(appDir, 'node_modules/.cache/vellum', String(process.pid));
mkdirSync(temp, { recursive: true });
try {
  await build({
    build: {
      chunkSizeWarningLimit: 2000,
      emptyOutDir:           true,
      outDir:                join(temp, 'next'),
      // one script: a page opened before a swap never asks for a part that is gone
      rolldownOptions:       { output: { codeSplitting: false } },
    },
    // an open page compares it with the one the server hands out
    define:   { 'import.meta.env.VITE_PAGE_CODE': JSON.stringify(code) },
    logLevel: 'warn',
    root:     appDir,
  });
  // what the server puts into every screen, as one script that runs before the screen's own
  await build({
    build: {
      emptyOutDir: false,
      lib:         {
        entry:    join(appDir, 'src/in-screen/in-screen.ts'),
        fileName: () => IN_SCREEN,
        formats:  [ 'iife' ],
        name:     'vellumInScreen',
      },
      outDir:          join(temp, 'next'),
      // it is read anew by every screen: what it does not use of wire/ stays out
      rolldownOptions: { treeshake: { moduleSideEffects: false } },
      copyPublicDir:   false,
    },
    configFile: false,
    logLevel:   'warn',
    resolve:    { alias: { '@': join(appDir, 'src') } },
    root:       appDir,
  });
  writeFileSync(join(temp, 'next/.code'), code);
  swapIn();
} finally {
  rmSync(temp, { force: true, recursive: true });
}
console.log('page:build: dist/ is new');

/** two builds can end at once: the later one moves the other's page away and takes its place */
function swapIn(tries = 5) {
  try {
    if (existsSync(dist)) renameSync(dist, join(temp, `last-${ tries }`));
    renameSync(join(temp, 'next'), dist);
  } catch (error) {
    if (tries === 0) throw error;
    swapIn(tries - 1);
  }
}
