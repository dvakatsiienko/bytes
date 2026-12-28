/**
 * what leaves the site as a file, drawn by Chrome from the app's own pages on this mac: his CV and the link's picture.
 *   node script/paper.ts write   makes both anew
 *   node script/paper.ts check   exit 1 when the pdf is not the CV of today: its words, its links, its look
 * ci has no Chrome of his and no pdf tools: there `paper.test.ts` compares two hashes, the words' and the file's.
 */
import { execFile, execFileSync, spawn } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import { content } from '../src/content.ts';
import { countNow, KYIV } from '../src/lib/years.ts';
import { fileHash, paperLinks, paperWords, wordsHash } from './paper-words.ts';

const APP = join(import.meta.dirname, '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PDF = join(APP, 'public/dima-vakatsiienko-cv.pdf');
const LINK_PICTURE = join(APP, 'src/app/opengraph-image.png');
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
// one moment for the whole run: it may go on over a midnight
const started = Temporal.Now.zonedDateTimeISO(KYIV);
const dir = mkdtempSync(join(tmpdir(), 'cv-paper-'));
const problems: string[] = [];
// a run that is stopped takes its server and its folder with it
let stopServer = () => {};
// `next dev` writes its own folder into this tracked file
const NEXT_ENV = join(APP, 'next-env.d.ts');
const nextEnv = readFileSync(NEXT_ENV);
const clean = () => {
  stopServer();
  writeFileSync(NEXT_ENV, nextEnv);
  rmSync(dir, {
    force:      true,
    maxRetries: 5,
    recursive:  true,
    retryDelay: 100,
  });
};

for (const signal of [ 'SIGHUP', 'SIGINT', 'SIGTERM' ] as const)
  process.once(signal, () => {
    clean();
    process.exit(1);
  });
try {
  const drawn = await draw();
  if (verb === 'write') {
    // the last good file goes only once the new one is read and right
    problems.push(...read(drawn.pdf));
    if (problems.length === 0) keep(drawn);
  } else {
    problems.push(...read(PDF));
    if (looks(PDF) !== looks(drawn.pdf))
      problems.push('it looks other than the page does now');
    if (!readFileSync(LINK_PICTURE).equals(readFileSync(drawn.picture)))
      problems.push("a sent link's picture looks other than its page does now");
  }
} finally {
  clean();
}

for (const problem of problems) console.error(`paper: ${ problem }`);
if (problems.length > 0) {
  console.error('paper: once the page is right, bun run paper:write');
  process.exit(1);
}
console.log(
  verb === 'write' ? 'paper: written, and read back' : 'paper: up to date',
);
console.log(`paper: it stays true until ${ nextChange() }, then print it anew`);

/** the first day the site says another year or another UTC offset than now */
function nextChange() {
  const said = (moment: Temporal.ZonedDateTime) =>
    JSON.stringify(countNow(content, moment));
  let day = started.startOfDay();

  // each day's last second: the clock moves in the middle of a night
  while (said(day.add({ days: 1 }).subtract({ seconds: 1 })) === said(started))
    day = day.add({ days: 1 });

  return day.toPlainDate().toString();
}

async function draw() {
  const url = await serve();
  const pdf = join(dir, 'cv.pdf');
  const picture = join(dir, 'link.png');
  await Promise.all([
    chrome(`${ url }/paper`, `--print-to-pdf=${ pdf }`, '--no-pdf-header-footer'),
    chrome(
      `${ url }/link-picture`,
      `--screenshot=${ picture }`,
      '--window-size=1200,630',
    ),
  ]);

  return { pdf, picture };
}

function keep(drawn: { pdf: string; picture: string }) {
  copyFileSync(drawn.pdf, PDF);
  copyFileSync(drawn.picture, LINK_PICTURE);
  writeFileSync(
    LINK_PICTURE.replace('.png', '.alt.txt'),
    `${ content.name }, ${ content.role }: ${ content.tagline }`,
  );
  writeFileSync(
    join(import.meta.dirname, 'paper-print.json'),
    `${ JSON.stringify({ file: fileHash(PDF), now: countNow(content, started), words: wordsHash(content) }, null, 2) }\n`,
  );
}

/** both sheets as pixels: a colour, a logo or a line that moved shows here, the hour of the print does not */
function looks(pdf: string) {
  return execFileSync('pdftoppm', [ '-r', '150', pdf ], {
    encoding:  'latin1',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function read(pdf: string) {
  const found: string[] = [];
  const now = countNow(content, started);
  const info = run('pdfinfo', pdf);

  for (const [ name, want ] of [
    [ 'Title', `${ content.name }, ${ content.role }` ],
    [ 'Tagged', 'yes' ],
    [ 'Pages', '2' ],
    [ 'Page size', '594.96 x 841.92 pts (A4)' ],
  ]) {
    const got = new RegExp(`^${ name }: +(.*)$`, 'm').exec(info)?.[ 1 ];
    if (got !== want) found.push(`${ name } is «${ got }», expected «${ want }»`);
  }

  // word by word in reading order: the gaps are what a hiring program splits by. a line may break after a hyphen
  const words = (text: string) =>
    text.replaceAll(/-\n/g, '-').trim().split(/\s+/);
  const said = words(run('pdftotext', '-raw', pdf, '-'));
  const wanted = words(paperWords(content, now).join(' '));
  const at = wanted.findIndex((word, index) => said[ index ] !== word);
  if (at >= 0 || said.length !== wanted.length) {
    const from = Math.max(0, (at < 0 ? wanted.length : at) - 3);
    const near = (list: string[]) => list.slice(from, from + 9).join(' ');
    found.push(
      `its words are not today's: «${ near(said) }», expected «${ near(wanted) }»`,
    );
  }

  // one after another as they stand; an address broken over two lines is there twice
  const links = [
    ...run('pdfinfo', '-url', pdf).matchAll(/(?:https|mailto):\S+/g),
  ]
    .map(([ link ]) => bareEnd(link))
    .filter((link, index, all) => link !== all[ index - 1 ]);
  const wantedLinks = paperLinks(content).map(bareEnd);
  const wrong = wantedLinks.findIndex((link, index) => link !== links[ index ]);
  if (wrong >= 0 || links.length !== wantedLinks.length)
    found.push(
      `link ${ wrong + 1 } leads to ${ links[ wrong ] }, expected ${ wantedLinks[ wrong ] }`,
    );

  const lowest = Math.max(
    ...[
      ...run('pdftotext', '-bbox', pdf, '-').matchAll(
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
    [
      'node_modules/next/dist/bin/next',
      'dev',
      '--hostname',
      'localhost',
      '--port',
      '0',
    ],
    { cwd: APP, stdio: [ 'ignore', 'pipe', 'pipe' ] },
  );
  stopServer = () => next.kill();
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

  const deadline = Date.now() + 40_000;

  while (Date.now() < deadline) {
    // next names its own address first, then the one that holds the folder
    const [ url ] = [ ...said.matchAll(/http:\/\/localhost:\d+/g) ].at(-1) ?? [];
    if (url && (await isUp(`${ url }/paper`))) return url;
    if (isOver && !url) break;
    await setTimeout(200);
  }
  throw new Error(`next dev did not serve the pages:\n${ said }`);
}

async function isUp(url: string) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(20_000) })).ok;
  } catch {
    return false;
  }
}

async function chrome(url: string, ...flags: string[]) {
  if (!(await isUp(url))) throw new Error(`${ url } does not answer`);
  await promisify(execFile)(
    CHROME,
    [
      '--headless',
      '--hide-scrollbars',
      '--no-first-run',
      // light, whatever this mac shows
      '--blink-settings=preferredColorScheme=1',
      `--user-data-dir=${ mkdtempSync(join(dir, 'profile-')) }`,
      '--virtual-time-budget=10000',
      ...flags,
      url,
    ],
    { killSignal: 'SIGKILL', timeout: 60_000 },
  );
}

/** Chrome ends a bare address with a slash */
function bareEnd(link: string) {
  return link.replace(/\/$/, '');
}

function run(tool: string, ...argv: string[]) {
  return execFileSync(tool, argv, { encoding: 'utf8' });
}
