/**
 * A blueprint's store under real kills: `node blueprint-kills.mjs [times, 50]`.
 * Two writers send 10 edits each at once; the process gets SIGKILL at one of
 * five points, at a random edit; a new process gets the same edits again. Then
 * every edit is in the file once, by the number it was first told. A tidy of ten
 * parts and a dig of nine are killed at the same points: all old or all new. After it, a
 * real git repo changes the file under the store. Writes only in its own temp
 * folder. Exit 1 on a miss.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { applyEdit } from '../../../../layout/index.ts';
import {
  readBlueprint,
  textOf,
} from '../../../../server/blueprint/blueprint-file.ts';
import { createBlueprintStore } from '../../../../server/blueprint/blueprint-store.ts';

const POINTS = [
  'before the log',
  'after the log',
  'before the swap',
  'after the swap',
  'after the mark',
];
const START = textOf(
  new Map([[ 'b1', { at: [ 0, 0 ], size: [ 240, 72 ], text: 'start' }]]),
);

const box = (text) => ({ at: [ 0, 0 ], size: [ 240, 72 ], text });

/** one writer's ten edits, each on what the ones before it were told */
const editsOf = (who) => {
  const add = (n) => ({
    does: 'add',
    id:   `${ who }-${ n }`,
    kind: 'box',
    part: box(`${ who }-${ n }`),
  });

  return [
    () => add(0),
    () => add(1),
    () => add(2),
    (told) => ({
      does: 'add',
      id:   `${ who }-3`,
      kind: 'arrow',
      part: { from: told[ 0 ], text: `${ who }-3`, to: told[ 1 ] },
    }),
    (told) => ({
      does: 'change',
      id:   `${ who }-4`,
      part: told[ 2 ],
      set:  { text: `${ who }-2 changed` },
    }),
    (told) => ({ does: 'delete', id: `${ who }-5`, part: told[ 1 ] }),
    () => ({ does: 'undo', edit: `${ who }-5`, id: `${ who }-6` }),
    (told) => ({ at: [ 300, 40 ], does: 'move', id: `${ who }-7`, part: told[ 0 ] }),
    (told) => ({ does: 'delete', id: `${ who }-8`, part: told[ 2 ] }),
    () => add(9),
  ];
};

/** ten parts in a heap, none pinned, and what a tidy makes of them */
const HEAP = new Map(
  Array.from({ length: 10 }, (_, n) => [
    `b${ n + 1 }`,
    { at: [ n * 30, (n % 3) * 20 ], size: [ 240, 72 ], text: `part ${ n }` },
  ]),
);
const DIG = {
  does: 'dig',
  draw: Array.from({ length: 9 }, (_, n) => `box p${ n }: part ${ n }`).join('\n'),
  id:   'dig',
  part: 's1',
};
/** the edits that change many parts at once, and what each begins with */
const LARGE = {
  dig: {
    edit:  DIG,
    start: new Map([
      [ 's1', { at: [ 0, 0 ], level: true, size: [ 240, 72 ], text: 'a level' }],
    ]),
  },
  tidy: { edit: { does: 'tidy', id: 'tidy' }, start: HEAP },
};

const [ , , mode, ...rest ] = process.argv;
if (mode in LARGE) {
  const [ root, point, then ] = rest;
  const store = createBlueprintStore({
    dir:    join(root, 'store'),
    file:   join(root, 'map.blueprint.json'),
    onStep: (step) => {
      if (step === point) process.kill(process.pid, 'SIGKILL');
    },
  });
  await store.start();
  const said = await store.edit(
    then ? { does: 'undo', edit: mode, id: then } : LARGE[ mode ].edit,
  );
  writeFileSync(1, `${ JSON.stringify(said) }\n`);
  process.exit();
}
if (mode === 'work') {
  const [ root, point, nth ] = rest;
  let seen = 0;
  const store = createBlueprintStore({
    dir:    join(root, 'store'),
    file:   join(root, 'map.blueprint.json'),
    onStep: (step) => {
      if (step !== point) return;
      seen += 1;
      if (seen === Number(nth)) process.kill(process.pid, 'SIGKILL');
    },
  });
  await store.start();
  await Promise.all(
    [ 'w1', 'w2' ].map(async (who) => {
      const told = [];

      for (const edit of editsOf(who)) {
        const asked = edit(told);
        const said = await store.edit(asked);
        told.push(said.part);
        writeFileSync(1, `${ JSON.stringify({ id: asked.id, ...said }) }\n`);
      }
    }),
  );
  process.exit();
}

const work = (...args) => run('work', ...args);
const run = (...args) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [ import.meta.filename, ...args ], {
      stdio: [ 'ignore', 'pipe', 'inherit' ],
    });
    let out = '';
    child.stdout.on('data', (data) => {
      out += data;
    });
    child.on('close', (code, signal) =>
      resolve({
        said: out
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line)),
        signal,
      }),
    );
  });

let misses = 0;
const check = (what, isGood, saw) => {
  if (isGood) return;
  misses += 1;
  console.log(`🐞 ${ what }`, JSON.stringify(saw).slice(0, 600));
};
const fresh = () => {
  const root = mkdtempSync(join(tmpdir(), 'vellum-kills-'));
  writeFileSync(join(root, 'map.blueprint.json'), START);

  return root;
};
const partsIn = (root) => {
  const read = readBlueprint(
    readFileSync(join(root, 'map.blueprint.json'), 'utf8'),
  );

  return read.is === 'good' ? [ ...read.blueprint ] : read;
};

/** what the twenty edits come to, whatever the order the two writers got in */
const RESULT = [
  'start',
  ...[ 'w1', 'w2' ].flatMap((who) => [ 0, 1, 3, 9 ].map((n) => `${ who }-${ n }`)),
].toSorted();

const once = async (point) => {
  const root = fresh();
  const nth = 1 + Math.floor(Math.random() * 20);
  const first = await work(root, point, nth);
  const file = partsIn(root);
  const second = await work(root, 'never', 0);
  const place = `killed ${ point }, edit ${ nth }`;
  check(`${ place }: it was killed`, first.signal === 'SIGKILL', first);
  check(`${ place }: the file opens right after`, Array.isArray(file), file);
  check(
    `${ place }: all twenty are saved the second time`,
    second.said.length === 20 && second.said.every(({ is }) => is === 'saved'),
    second.said.filter(({ is }) => is !== 'saved'),
  );
  check(
    `${ place }: one that was told keeps its number`,
    first.said.every(({ id, part }) =>
      second.said.some((one) => one.id === id && one.part === part),
    ),
    [ first.said, second.said ],
  );
  const parts = partsIn(root);
  check(
    `${ place }: each edit is in the file once`,
    JSON.stringify(parts.map(([ , { text }]) => text).toSorted()) ===
      JSON.stringify(RESULT) &&
      parts.filter(([ , { at }]) => at?.[ 0 ] === 300).length === 2,
    parts,
  );
  check(
    `${ place }: nothing is left beside it`,
    readdirSync(root).toSorted().join() === 'map.blueprint.json,store',
    readdirSync(root),
  );
  rmSync(root, { recursive: true });
};

const onceLarge = async (which, point) => {
  const { edit, start } = LARGE[ which ];
  const [ old, made ] = [ start, applyEdit(start, edit, {}).blueprint ].map(textOf);
  const root = mkdtempSync(join(tmpdir(), 'vellum-kills-'));
  const file = join(root, 'map.blueprint.json');
  writeFileSync(file, old);
  const now = () => readFileSync(file, 'utf8');
  const first = await run(which, root, point);
  const after = now();
  const isIn = point === 'after the swap' || point === 'after the mark';
  const second = await run(which, root, 'never');
  const again = now();
  // the undo itself dies there too: all of it or none, and sent again it is done once
  const cut = await run(which, root, point, 'back');
  const halfway = now();
  const back = await run(which, root, 'never', 'back');
  check(
    `a ${ which } killed ${ point }: ${ isIn ? 'all new' : 'all old' }, all new after the same edit again, and an undo killed there gives all the old bytes or none, and the same one again all`,
    first.signal === 'SIGKILL' &&
      old !== made &&
      after === (isIn ? made : old) &&
      second.said[ 0 ]?.is === 'saved' &&
      again === made &&
      cut.signal === 'SIGKILL' &&
      halfway === (isIn ? old : made) &&
      back.said[ 0 ]?.is === 'saved' &&
      now() === old,
    [ first, after, second, again, now() ],
  );
  rmSync(root, { recursive: true });
};

const times = Number(mode ?? 50);

for (const point of POINTS) {
  const before = misses;

  // a few at a time: each is two processes of node
  for (let done = 0; done < times; done += 5)
    await Promise.all(
      Array.from({ length: Math.min(5, times - done) }, () => once(point)),
    );
  await Promise.all(Object.keys(LARGE).map((which) => onceLarge(which, point)));
  console.log(
    `${ misses === before ? '✅' : '🐞' } killed ${ point }: ${ times } times, a tidy and a dig once`,
  );
}

// git itself, on a branch that has other parts, an older drawing, or none
const root = fresh();
const repo = join(root, 'repo');
const file = join(repo, 'map.blueprint.json');
const git = (...args) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=x',
      '-c',
      'user.email=x@x',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { cwd: repo, encoding: 'utf8', stdio: 'pipe' },
  );
mkdirSync(repo);
git('init', '-q', '-b', 'main');
git('commit', '-q', '--allow-empty', '-m', 'none');
git('branch', 'none');
writeFileSync(file, START);
git('add', '.');
git('commit', '-q', '-m', 'one');
git('switch', '-q', '-c', 'theirs');
writeFileSync(
  file,
  textOf(
    new Map([
      [ 'b1', box('theirs') ],
      [ 'b2', box('theirs too') ],
    ]),
  ),
);
git('commit', '-qam', 'theirs');
git('switch', '-q', 'main');

let onStep = () => {};
const open = async () => {
  const store = createBlueprintStore({
    dir:    join(root, 'store'),
    file,
    onStep: (step) => onStep(step),
  });
  await store.start();

  return store;
};
const textsNow = () =>
  [ ...readBlueprint(readFileSync(file, 'utf8')).blueprint.values() ]
    .map(({ text }) => text)
    .join();
let store = await open();
const add = (text) =>
  store.edit({ does: 'add', id: text, kind: 'box', part: box(text) });

onStep = (step) => {
  if (step !== 'before the swap') return;
  onStep = () => {};
  git('switch', '-q', 'theirs');
};
await add('mine');
check(
  'a checkout between the look and the swap: the edit is on top of it',
  textsNow() === 'theirs,theirs too,mine',
  textsNow(),
);

const drawn = readFileSync(file, 'utf8');
git('checkout', '-q', '-f', 'main');
await store.read();
const [ kept ] = await store.versions();
await store.giveBack(kept.name);
check(
  'a drawing nobody committed, wiped by a checkout: given back',
  readFileSync(file, 'utf8') === drawn,
  textsNow(),
);

git('checkout', '-q', '-f', 'main');
await add('saved');
git('checkout', '-q', '--', '.');
store = await open();
check(
  'a saved edit, a checkout to before it, a restart: it stays gone',
  textsNow() === 'start' && git('status', '--short') === '',
  textsNow(),
);
await add('next');
check(
  'the diff of one add is one line',
  git('diff', '--numstat').startsWith('1\t0\t'),
  git('diff'),
);

git('checkout', '-q', '-f', 'none');
const said = await add('nowhere');
check(
  'a branch without it: not now, and no file made',
  said.is === 'not now' && git('status', '--short') === '',
  said,
);
rmSync(root, { recursive: true });
console.log(
  misses === 0 ? '✅ git under the store: 5 of 5' : `🐞 ${ misses } misses`,
);
process.exit(misses === 0 ? 0 : 1);
