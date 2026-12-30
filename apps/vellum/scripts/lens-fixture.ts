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

import { firstThere } from '../server/first-there.ts';
import { DESIGN_FOLDERS } from '../wire/index.ts';

const usage = `lens:fixture [--if-missing] [<take project dir>] — the test design, made from real screens

  copies a studio take's screens into fixtures/speak/screens (gitignored) and plants the pins
  fixtures/speak/decisions.json points at: ask-1 and ask-2 get an element, ask-3 gets none, so it
  says that its spot is gone. the studio files are never touched. it also clears replies/, so
  every run starts from three open decisions. with --if-missing it leaves screens that are there alone.

  default dir: speak/takes/merge/project in the studio's folder of designs, under either of its names`;

/** [screen, the exact markup to find, the pin to plant on it] */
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
const design = resolve(import.meta.dirname, '../fixtures/speak');
const screens = join(design, 'screens');
if (values[ 'if-missing' ] && existsSync(screens)) process.exit(0);

const [ arg ] = positionals;
const takesIn = (folder: string) =>
  join(homedir(), 'projects/studio', folder, 'speak/takes/merge/project');
const source = resolve(
  arg ?? firstThere([ takesIn(DESIGN_FOLDERS[ 0 ]), takesIn(DESIGN_FOLDERS[ 1 ]) ]),
);
if (!existsSync(join(source, 'canvas.json'))) {
  console.error(`lens:fixture: no canvas.json in ${ source }`);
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
const next = join(temp, 'screens');
cpSync(source, next, { recursive: true });

for (const [ screen, anchor, id ] of pins) {
  const file = join(next, screen);
  const html = readFileSync(file, 'utf8');
  if (html.split(anchor).length !== 2) {
    console.error(`lens:fixture: ${ screen } must hold «${ anchor }» exactly once`);
    process.exit(2);
  }
  writeFileSync(
    file,
    html.replace(anchor, anchor.replace('>', ` id="${ id }">`)),
  );
}
if (!values[ 'if-missing' ]) rmSync(screens, { force: true, recursive: true });
try {
  renameSync(next, screens);
} catch (error) {
  // another run made them meanwhile
  if (!values[ 'if-missing' ] || !existsSync(screens)) throw error;
}
rmSync(join(design, 'replies'), { force: true, recursive: true });
console.log(
  `lens:fixture: ${ screens } — ${ pins.length } pins planted, answers cleared`,
);
