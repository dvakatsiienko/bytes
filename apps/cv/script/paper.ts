/**
 * what leaves the site as a file, drawn by Chrome from the app's own pages on this mac: his CV and the link's picture.
 *   node script/paper.ts write   makes both anew
 *   node script/paper.ts check   reads the pdf back; exit 1 when it is not the CV of today, word for word
 * ci has no Chrome of his and no pdf tools: there `paper.test.ts` compares the words' hash alone.
 */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import { content } from '../src/content.ts';
import { countNow, KYIV } from '../src/lib/years.ts';
import { paperLinks, paperWords, wordsHash } from './paper-words.ts';

const APP = join(import.meta.dirname, '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PDF = join(APP, 'public/dima-vakatsiienko-cv.pdf');
const LINK_PICTURE = join(APP, 'src/app/opengraph-image');
/** 297 mm less the sheet's 12 mm of air, in points */
const SHEET_END = 808;

const verb = process.argv[ 2 ];
if (verb !== 'write' && verb !== 'check') {
  console.error('usage: paper.ts write | check');
  process.exit(2);
}
if (process.platform !== 'darwin') {
  console.log("paper: printed and read on dima's mac only");
  process.exit(0);
}
if (verb === 'write') await write();
const problems = read();

for (const problem of problems) console.error(`paper: ${ problem }`);
if (problems.length > 0) process.exit(1);
console.log(
  verb === 'write' ? 'paper: written, and read back' : 'paper: up to date',
);

async function write() {
  const { stop, url } = await serve();
  try {
    await chrome(
      `${ url }/paper`,
      '--print-to-pdf',
      PDF,
      '--no-pdf-header-footer',
    );
    await chrome(
      `${ url }/link-picture`,
      '--screenshot',
      `${ LINK_PICTURE }.png`,
      '--window-size=1200,630',
    );
  } finally {
    stop();
  }
  writeFileSync(
    `${ LINK_PICTURE }.alt.txt`,
    `${ content.name }, ${ content.role }: ${ content.tagline }`,
  );
  writeFileSync(
    join(import.meta.dirname, 'paper-words.json'),
    `${ JSON.stringify({ hash: wordsHash(content) }, null, 2) }\n`,
  );
}

function read() {
  const found: string[] = [];
  const now = countNow(content, Temporal.Now.zonedDateTimeISO(KYIV));
  const info = run('pdfinfo', PDF);

  for (const [ name, want ] of [
    [ 'Title', `${ content.name }, ${ content.role }` ],
    [ 'Tagged', 'yes' ],
    [ 'Pages', '2' ],
    [ 'Page size', '594.96 x 841.92 pts (A4)' ],
  ]) {
    const got = new RegExp(`^${ name }: +(.*)$`, 'm').exec(info)?.[ 1 ];
    if (got !== want) found.push(`${ name } is «${ got }», expected «${ want }»`);
  }

  // every letter in reading order, spaces aside: a line of the pdf breaks where the page does
  const letters = (text: string) => text.replaceAll(/\s/g, '');
  const said = letters(run('pdftotext', '-raw', PDF, '-'));
  const wanted = letters(paperWords(content, now).join(''));
  if (said !== wanted) {
    const at = [ ...wanted ].findIndex((letter, index) => said[ index ] !== letter);
    const from = Math.max(0, at - 20);
    found.push(
      `its words are not today's: «${ said.slice(from, at + 30) }», expected «${ wanted.slice(from, at + 30) }»`,
    );
  }
  // the gaps between words are what a hiring program splits by
  if (!run('pdftotext', '-raw', PDF, '-').includes(content.name))
    found.push('his name lost its space');

  const links = new Set(
    [ ...run('pdfinfo', '-url', PDF).matchAll(/(?:https|mailto):\S+/g) ].map(
      ([ link ]) => bareEnd(link),
    ),
  );
  const wantedLinks = new Set(paperLinks(content).map(bareEnd));
  const missing = [ ...wantedLinks ].filter((link) => !links.has(link));
  if (missing.length > 0) found.push(`links lost: ${ missing.join(', ') }`);
  if (links.size > wantedLinks.size)
    found.push('it has a link the content does not');

  const lowest = Math.max(
    ...[
      ...run('pdftotext', '-bbox', PDF, '-').matchAll(
        /yMax="([\d.]+)">(?!\d<|\/<)/g,
      ),
    ].map(([ , bottom ]) => Number(bottom)),
  );
  if (lowest > SHEET_END)
    found.push(
      `a word stands at ${ lowest } pt, past the sheet's end at ${ SHEET_END }`,
    );

  return found;
}

/** the pages it prints exist in `next dev` alone. one that already runs for this folder is used and left running */
async function serve() {
  const next = spawn(
    'node',
    [ 'node_modules/next/dist/bin/next', 'dev', '--port', '0' ],
    { cwd: APP, stdio: [ 'ignore', 'pipe', 'pipe' ] },
  );
  let said = '';
  let isOver = false;
  const hear = (chunk: Buffer) => {
    said += String(chunk);
  };
  next.stdout.on('data', hear);
  next.stderr.on('data', hear);
  next.on('exit', () => {
    isOver = true;
  });

  for (let tries = 0; tries < 150; tries++) {
    // next names its own address first, then the one that holds the folder
    const [ url ] = [ ...said.matchAll(/http:\/\/localhost:\d+/g) ].at(-1) ?? [];
    if (url && (await isUp(`${ url }/paper`)))
      return { stop: () => next.kill(), url };
    if (isOver && !url) break;
    await setTimeout(200);
  }
  next.kill();
  throw new Error(`next dev did not serve the pages:\n${ said }`);
}

async function isUp(url: string) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

/** draws into a temp file first: a page that failed never lands over the last good one */
async function chrome(
  url: string,
  flag: string,
  target: string,
  ...flags: string[]
) {
  if (!(await isUp(url))) throw new Error(`${ url } does not answer`);
  const dir = mkdtempSync(join(tmpdir(), 'cv-paper-'));
  const drawn = join(dir, basename(target));
  try {
    await promisify(execFile)(CHROME, [
      '--headless',
      '--hide-scrollbars',
      '--no-first-run',
      // light, whatever this mac shows
      '--blink-settings=preferredColorScheme=1',
      `--user-data-dir=${ join(dir, 'profile') }`,
      '--virtual-time-budget=10000',
      `${ flag }=${ drawn }`,
      ...flags,
      url,
    ]);
    copyFileSync(drawn, target);
  } finally {
    rmSync(dir, {
      force:      true,
      maxRetries: 5,
      recursive:  true,
      retryDelay: 100,
    });
  }
}

/** Chrome ends a bare address with a slash */
function bareEnd(link: string) {
  return link.replace(/\/$/, '');
}

function run(tool: string, ...argv: string[]) {
  return execFileSync(tool, argv, { encoding: 'utf8' });
}
