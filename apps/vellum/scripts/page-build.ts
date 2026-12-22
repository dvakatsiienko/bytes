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
    logLevel: 'warn',
    root:     appDir,
  });
  writeFileSync(join(temp, 'next/.code'), code);
  if (existsSync(dist)) renameSync(dist, join(temp, 'last'));
  renameSync(join(temp, 'next'), dist);
} finally {
  rmSync(temp, { force: true, recursive: true });
}
console.log('page:build: dist/ is new');
