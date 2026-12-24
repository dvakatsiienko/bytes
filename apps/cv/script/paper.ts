/**
 * what leaves the site as a file, drawn by Chrome from the app's own pages on this mac.
 *   node script/paper.ts write   makes the files anew
 */
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const APP = join(import.meta.dirname, '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LINK_PICTURE = join(APP, 'src/app/opengraph-image.png');

await write();

async function write() {
  const { stop, url } = await serve();
  try {
    await chrome(
      '--window-size=1200,630',
      `--screenshot=${ LINK_PICTURE }`,
      `${ url }/link-picture`,
    );
    console.log('paper: written');
  } finally {
    stop();
  }
}

/** the pages it prints exist in `next dev` alone */
async function serve() {
  const next = spawn(
    'node',
    [ 'node_modules/next/dist/bin/next', 'dev', '--port', '0' ],
    { cwd: APP, stdio: [ 'ignore', 'pipe', 'pipe' ] },
  );
  let said = '';
  const url = await new Promise<string>((resolve, reject) => {
    const hear = (chunk: Buffer) => {
      said += String(chunk);
      // a dev server that already runs for this folder is named the same way, and serves the same pages
      const found = /Local:\s+(http:\/\/localhost:\d+)/.exec(said)?.[ 1 ];
      if (found) resolve(found);
    };
    next.stdout.on('data', hear);
    next.stderr.on('data', hear);
    next.on('exit', () =>
      reject(new Error(`next dev did not start:\n${ said }`)),
    );
  });

  return { stop: () => next.kill(), url };
}

async function chrome(...argv: string[]) {
  await promisify(execFile)(CHROME, [
    '--headless',
    '--hide-scrollbars',
    '--no-first-run',
    `--user-data-dir=${ mkdtempSync(join(tmpdir(), 'cv-paper-')) }`,
    '--virtual-time-budget=10000',
    ...argv,
  ]);
}
