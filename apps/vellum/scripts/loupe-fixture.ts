import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const usage = `loupe:fixture [--if-missing] [<take project dir>] — the test job, made from real boards

  copies a studio take's boards into fixtures/speak/boards (gitignored) and plants the pins
  fixtures/speak/asks.json points at: ask-1 and ask-2 get an element, ask-3 gets none, so it
  says that its spot is gone. the studio files are never touched. it also clears replies/, so
  every run starts from three open asks. with --if-missing it leaves boards that are there alone.

  default dir: ~/projects/studio/jobs/speak/takes/merge/project`;

/** [board, the exact markup to find, the pin to plant on it] */
const pins = [
  [ 'Main.dc.html', '<footer class="chrome">', 'ask-1' ],
  [ 'admin-1728.dc.html', '<header class="chrome hdr">', 'ask-2' ],
] as const;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options:          {
    help:         { short: 'h', type: 'boolean' },
    'if-missing': { type: 'boolean' },
  },
});
if (values.help) {
  console.log(usage);
  process.exit(0);
}
const job = resolve(import.meta.dirname, '../fixtures/speak');
const boards = join(job, 'boards');
if (values[ 'if-missing' ] && existsSync(boards)) process.exit(0);

const [ arg ] = positionals;
const source = resolve(
  arg ?? join(homedir(), 'projects/studio/jobs/speak/takes/merge/project'),
);
if (!existsSync(join(source, 'canvas.json'))) {
  console.error(`loupe:fixture: no canvas.json in ${ source }`);
  process.exit(2);
}

// made beside and moved in whole: a kit run next to this one never copies half of it
const temp = resolve(
  import.meta.dirname,
  '../node_modules/.cache/vellum',
  `fixture-${ process.pid }`,
);
mkdirSync(temp, { recursive: true });
process.on('exit', () => rmSync(temp, { force: true, recursive: true }));
const next = join(temp, 'boards');
cpSync(source, next, { recursive: true });

for (const [ board, anchor, id ] of pins) {
  const file = join(next, board);
  const html = readFileSync(file, 'utf8');
  if (html.split(anchor).length !== 2) {
    console.error(`loupe:fixture: ${ board } must hold «${ anchor }» exactly once`);
    process.exit(2);
  }
  writeFileSync(
    file,
    html.replace(anchor, anchor.replace('>', ` id="${ id }">`)),
  );
}
if (!values[ 'if-missing' ]) rmSync(boards, { force: true, recursive: true });
try {
  renameSync(next, boards);
} catch (error) {
  // another run made them meanwhile
  if (!values[ 'if-missing' ] || !existsSync(boards)) throw error;
}
rmSync(join(job, 'replies'), { force: true, recursive: true });
console.log(
  `loupe:fixture: ${ boards } — ${ pins.length } pins planted, answers cleared`,
);
