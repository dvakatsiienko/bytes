/**
 * «rename» and «delete» on a drawing's card: `node blueprint-rename.mjs <port>`. With all that was said and done on it, by mouse and by
 * keys, heard by a page and a `wait` on the old name, taken back by the undo line, and refused with the reason. In its own temp
 * folder. Exit 1 on a miss.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';
import { app } from './drive.mjs';

const {
  ab,
  call,
  check,
  close,
  env,
  fileOf,
  js,
  port,
  press,
  rest,
  root,
  serve,
  tally,
  type,
  until,
  url,
  vellum,
} = await openRoom({ repos: [ 'frame', 'bytes' ] });

for (const repo of [ 'frame', 'bytes' ]) mkdirSync(join(root, repo, 'vellum'));
const storeOf = (name) => join(root, 'data/blueprints/frame', name);
const box = (x, more) => ({
  at:   [ x, 0 ],
  size: [ 160, 80 ],
  text: 'one',
  ...more,
});
const put = (name, parts, repo) =>
  writeFileSync(
    fileOf(name, repo),
    typeof parts === 'string'
      ? parts
      : JSON.stringify({ ...parts, version: 4 }),
  );
const DRAWING = {
  b1: box(0),
  b2: box(32, { at: [ 32, 72 ], in: 's1', text: 'inside' }),
  s1: { at: [ 400, 0 ], level: true, size: [ 240, 200 ], text: 'a level' },
};
const browser = 'agent-browser';
/** another browser of his, with a store of its own */
const other = (...args) =>
  execFileSync(browser, [ '--session', `rename-other-${ port }`, ...args ], {
    encoding: 'utf8',
  }).trim();
const read = () => document.body.innerText;
const otherSays = () => other('eval', `(${ read })()`);

const seen = () =>
  js(() => ({
    deleted: [ ...document.querySelectorAll('[data-deleted]') ].map((one) =>
      one.innerText.replace(/\s+/gu, ' ').trim(),
    ),
    field:
      document.activeElement?.getAttribute('aria-label') ??
      document.activeElement?.innerText ??
      '',
    missing: document.querySelector('[role=alert]')?.innerText ?? '',
    names:   [ ...document.querySelectorAll('main li a') ].map(
      (one) => one.innerText,
    ),
    undo: [ ...document.querySelectorAll('[data-undo] li') ].map((one) =>
      one.innerText.replace(/\s+/gu, ' '),
    ),
    why: [ ...document.querySelectorAll('main li output') ]
      .map((one) => one.innerText)
      .join(''),
  }));
const list = async () => {
  ab('open', `${ url }/blueprint`);
  await until(seen, ({ names }) => names.length > 0);
};
/** by the mouse: over the card first, as the button shows then */
const does = async (what, name) => {
  const at = js((label) => {
    const button = document.querySelector(`[aria-label="${ label }"]`);
    button.scrollIntoView({ block: 'center' });
    const { height, width, x, y } = button.getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, `${ what } ${ name }`);
  press(at);
  await rest(100);
};
const renameTo = async (name, to) => {
  await does('rename', name);
  type(to);
  ab('press', 'Enter');
};
const undo = () =>
  js(() => document.querySelector('[data-undo] li:last-child button').click());

let wait;
try {
  await serve();
  put('map', DRAWING);
  put('here', { b1: box(0) }, 'bytes');
  put('broken', '{"b1": ');
  put('elsewhere', { b1: box(0) });
  renameSync(fileOf('elsewhere'), join(root, 'elsewhere.json'));
  symlinkSync(join(root, 'elsewhere.json'), fileOf('linked'));
  put('zoo', { b1: box(0) });
  await call('/map/edit', {
    by:   'dima',
    does: 'change',
    id:   'r1',
    part: 'b1',
    set:  { text: 'his' },
  });
  await call('/map/comments', {
    by:     'dima',
    writes: [{ id: 'rc', kind: 'open', spot: { part: 'b1' }, text: 'why so' }],
  });
  wait = spawn(
    process.execPath,
    [ 'cli/vellum.ts', 'blueprint', 'map', 'wait', '--as', 'clio' ],
    { cwd: app, env },
  );
  let waitSays = '';

  for (const stream of [ wait.stdout, wait.stderr ])
    stream.on('data', (data) => {
      waitSays += data;
    });

  ab('set', 'viewport', '1440', '900');
  // the level is open in this browser
  ab('open', `${ url }/blueprint/map/s1`);
  await until(
    () => js(read),
    (words) => words.includes('a level'),
  );
  js(
    (ids) => {
      localStorage.setItem(
        'vellum-open:map',
        JSON.stringify({ drawing: 0, ids }),
      );
    },
    [ 's1' ],
  );
  // the other browser has it open, and an edit there finds no server
  other('open', `${ url }/blueprint/map/b1`);
  await until(otherSays, (words) => words.includes('his'));
  other('network', 'route', '**/edit', '--abort');
  other('press', 'Backspace');
  await rest(500);

  await list();
  const hidden = js(() =>
    [ ...document.querySelectorAll('[data-card-does]') ]
      .map((one) => getComputedStyle(one).opacity)
      .join(),
  );
  ab('hover', 'a[href="/blueprint/map"]');
  await rest(300);
  const shown = js(
    () =>
      [ ...document.querySelectorAll('[data-card-does]') ].filter(
        (one) => getComputedStyle(one).opacity === '1',
      ).length,
  );
  check(
    'a card has its two buttons once the pointer is on it, and no other has',
    !hidden.includes('1') && shown === 1,
    { hidden, shown },
  );

  await does('rename', 'map');
  const line = await seen();
  type('here');
  await rest(100);
  const taken = await seen();
  ab('press', 'Enter');
  ab('press', 'Meta+a');
  js(() => document.activeElement.select());
  type('Map 2');
  await rest(100);
  const bad = await seen();
  ab('press', 'Escape');
  await rest(100);
  const left = await seen();
  check(
    'a line with its name opens in the card; a taken name and a bad one are said beside it; `esc` leaves all as it was',
    line.field === 'new name of map' &&
      taken.why === 'here is in bytes already' &&
      bad.why.includes('lower-case letters') &&
      left.field === 'rename map' &&
      left.why === '' &&
      left.names.includes('map') &&
      existsSync(fileOf('map')),
    { bad, left, line, taken },
  );

  // git brings one in that this page has not heard of
  await does('rename', 'map');
  put('late', { b1: box(0) }, 'bytes');
  type('late');
  ab('press', 'Enter');
  const late = await until(seen, ({ why }) => why !== '');
  check(
    'one that git brought in meanwhile is refused by the server, beside the line',
    late.why === 'late is in bytes already' && existsSync(fileOf('map')),
    late,
  );
  ab('press', 'Escape');

  const before = readFileSync(fileOf('map'), 'utf8');
  await renameTo('map', 'plan');
  const renamed = await until(seen, ({ field }) => field === 'plan');
  const drawing = await call('/plan');
  check(
    '`⏎` renames it: the card has the new name and the focus, and the drawing its edits, its comment and its open level',
    renamed.names.includes('plan') &&
      !renamed.names.includes('map') &&
      renamed.undo[ 0 ] === 'map is plan now undo' &&
      readFileSync(fileOf('plan'), 'utf8') === before &&
      drawing.comments?.length === 1 &&
      drawing.steps?.undo &&
      js(() =>
        JSON.parse(localStorage.getItem('vellum-open:plan'))?.ids.join(),
      ) === 's1',
    { drawing, renamed },
  );
  const heard = await until(
    () => waitSays,
    (words) => words.includes('no blueprint map'),
  );
  const page = await until(otherSays, (words) =>
    words.includes('no blueprint map'),
  );
  other('network', 'unroute');
  const kept = await until(otherSays, (words) => words.includes('not done'));
  // a page that is loaded anew has the list alone to say it on
  other('open', `${ url }/blueprint/map`);
  const anew = await until(otherSays, (words) => words.includes('not done'));
  check(
    'the other browser and a `wait` hear that there is no such blueprint, its edit stays there with why it was not done, over a reload too, and nothing makes the old name anew',
    heard.includes('no blueprint map') &&
      page.includes('there is no blueprint map') &&
      [ kept, anew ].every(
        (words) =>
          words.includes('delete b1') &&
          words.includes('there is no blueprint map'),
      ) &&
      !existsSync(fileOf('map')) &&
      !existsSync(storeOf('map')),
    { anew, heard, kept, page },
  );
  undo();
  const back = await until(seen, ({ names }) => names.includes('map'));
  await rest(2500);
  const whole = readFileSync(fileOf('map'), 'utf8');
  check(
    'the undo brings the old name back as it was: what was refused meanwhile lands on nothing by itself',
    !back.names.includes('plan') &&
      (await call('/map')).comments?.length === 1 &&
      whole === before,
    { back, whole },
  );

  // words typed in the other browser, on a part and in a comment, and the page goes
  const typedThere = async (keys, words, at = 'map/b1', shown = 'his') => {
    other('open', `${ url }/blueprint/${ at }`);
    await until(otherSays, (says) => says.includes(shown));

    for (const key of keys) other('press', key);
    await rest(300);
    other('keyboard', 'type', words);
    await rest(300);
  };
  await typedThere([ 'c', 'Enter' ], 'typed in a comment');
  await typedThere([ 'Alt+Enter' ], ' typed on a part');
  other('open', `${ url }/blueprint/map`);
  const bytes = readFileSync(fileOf('map'));
  js(() => document.querySelector('[aria-label="delete map"]').focus());
  ab('press', 'Tab');
  ab('press', 'Shift+Tab');
  await rest(300);
  const byKeys = js(
    () => getComputedStyle(document.activeElement.parentElement).opacity,
  );
  ab('press', 'Enter');
  const gone = await until(seen, ({ names }) => !names.includes('map'));
  const otherGone = await until(otherSays, (words) =>
    words.includes('no blueprint map'),
  );
  await rest(1500);
  check(
    '«delete», by keys: the file goes, «undo» has the focus, the other page says so, and nothing makes it anew',
    byKeys === '1' &&
      gone.undo.at(-1) === 'map is deleted undo' &&
      gone.field === 'undo: map is deleted' &&
      gone.deleted.length === 0 &&
      otherGone.includes('there is no blueprint map') &&
      !existsSync(fileOf('map')) &&
      existsSync(storeOf('map')),
    { byKeys, gone, otherGone },
  );
  undo();
  await rest(100);
  const onItsWay = await seen();
  const again = await until(seen, ({ field }) => field === 'map');
  check(
    'its undo gives the same bytes back, with the comment, and nothing offers it a second time meanwhile',
    onItsWay.deleted.length === 0 &&
      again.names.includes('map') &&
      readFileSync(fileOf('map')).equals(bytes) &&
      (await call('/map')).comments?.length === 1,
    { again, onItsWay },
  );

  js(() => document.querySelector('[aria-label="delete map"]').focus());
  ab('press', 'Enter');
  await until(seen, ({ field }) => field === 'undo: map is deleted');
  await rest(10_000);
  const over = await until(seen, (now) => now.undo.length === 0);
  check(
    'after ten seconds the undo line goes, the focus goes on to the next card, and a line under the list says it still',
    over.field === 'zoo' && over.deleted.join() === 'map is deleted give back',
    over,
  );
  const boxes = () =>
    JSON.parse(
      other(
        'eval',
        `(${ () => [ ...document.querySelectorAll('[data-left-behind]') ].map((one) => one.innerText).join('') })()`,
      ),
    );
  other('open', `${ url }/blueprint/map`);
  const lines = await until(boxes, (words) => words !== '');
  other(
    'eval',
    `(${ () => document.querySelector('[data-left-behind] button').click() })()`,
  );
  await rest(300);
  const thrown = boxes();
  other(
    'eval',
    `(${ () => document.querySelector('[data-undo] li:last-child button').click() })()`,
  );
  await rest(300);
  check(
    'what he typed there and did not send stands over the cards, by the name it was for, and one he throws away comes back by its undo',
    lines.startsWith('typed and not saved in blueprint/map') &&
      [ 'typed on a part', 'typed in a comment' ].every((words) =>
        lines.includes(words),
      ) &&
      !thrown.includes('typed in a comment') &&
      thrown.includes('typed on a part') &&
      boxes().includes('typed in a comment'),
    { lines, thrown },
  );
  await list();
  js(() =>
    [ ...document.querySelectorAll('main li button') ]
      .find((one) => one.innerText.includes('new blueprint'))
      .click(),
  );
  type('map');
  const newOne = await until(seen, ({ why }) => why !== '');
  ab('press', 'Enter');
  ab('press', 'Escape');
  await does('rename', 'zoo');
  type('map');
  const other2 = await until(seen, ({ why }) => why !== '');
  const ways = js(
    () => document.querySelectorAll('[aria-label="give back map"]').length,
  );
  ab('press', 'Enter');
  await rest(300);
  check(
    'its name is taken still, for a new one and for a rename, with «give back» beside it',
    newOne.why === 'map is deleted' &&
      other2.why === 'map is deleted' &&
      ways === 2 &&
      !existsSync(fileOf('map')) &&
      existsSync(fileOf('zoo')),
    { newOne, other2, ways },
  );
  await does('give back', 'map');
  const beside = await until(seen, ({ field }) => field === 'map');
  check(
    '«give back» there brings the same bytes, with the comment, and the zoo keeps its name',
    beside.names.includes('map') &&
      beside.names.includes('zoo') &&
      beside.deleted.length === 0 &&
      readFileSync(fileOf('map')).equals(bytes) &&
      (await call('/map')).comments?.length === 1,
    beside,
  );

  for (const name of [ 'old', 'p1', 'p2', 'p3' ]) {
    put(name, DRAWING);
    await call(`/${ name }`);
    await call(`/${ name }/delete`, {});
  }
  const longAgo = new Date(Date.now() - 8 * 86_400_000);
  utimesSync(join(storeOf('old'), 'deleted'), longAgo, longAgo);
  await list();
  const three = await until(seen, ({ deleted }) => deleted.length > 0);
  js(() => document.querySelector('[data-deleted] button').click());
  const names = await until(seen, ({ deleted }) => deleted[ 0 ]?.includes('p1'));
  js(() => document.querySelector('[aria-label="give back p2"]').click());
  const two = await until(seen, ({ field }) => field === 'p2');
  const command = await vellum([ 'blueprint', 'old', 'give-back', 'last' ]);
  check(
    'three deleted ones are one line that opens to their names; one of 8 days ago is not on it, and the command brings it back',
    three.deleted.join() === '3 deleted' &&
      names.deleted.join() ===
        '3 deleted p3 give back p2 give back p1 give back' &&
      two.deleted.join() === '2 deleted p3 give back p1 give back' &&
      command.code === 0 &&
      existsSync(fileOf('p2')) &&
      existsSync(fileOf('old')),
    { command, names, three, two },
  );

  for (const [ name, why ] of [
    [ 'broken', 'broken' ],
    [ 'linked', 'is a link' ],
  ]) {
    await list();
    await does('delete', name);
    const said = await until(seen, (now) => now.why !== '');
    await renameTo(name, 'moved');
    const alike = await until(seen, (now) => now.why !== '');
    check(
      `${ name }: both are refused with the reason, and nothing on the disk changed`,
      said.why.includes(why) &&
        alike.why.includes(why) &&
        existsSync(fileOf(name)) &&
        !existsSync(fileOf('moved')),
      { alike, said },
    );
  }

  // an edit of this browser that its server has not
  ab('open', `${ url }/blueprint/zoo/b1`);
  await until(
    () => js(() => location.pathname),
    (path) => path.endsWith('b1'),
  );
  await rest(500);
  ab('network', 'route', '**/edit', '--abort');
  ab('press', 'Backspace');
  await rest(500);
  await list();
  await does('delete', 'zoo');
  const unsaved = await until(seen, (now) => now.why !== '');
  check(
    'one with an edit that is not saved is refused by the page',
    unsaved.why === 'something on it is not saved yet: open it first' &&
      existsSync(fileOf('zoo')),
    unsaved,
  );
  ab('network', 'unroute');

  for (const [ scheme, wide, high ] of [
    [ 'light', 1440, 900 ],
    [ 'dark', 390, 844 ],
  ]) {
    ab('set', 'viewport', String(wide), String(high));
    ab('set', 'media', scheme);
    await list();
    const places = () =>
      js(() =>
        [ ...document.querySelectorAll('main li a') ]
          .map((one) =>
            Math.round(one.closest('li').getBoundingClientRect().height),
          )
          .join(),
      );
    const were = places();
    await does('rename', 'map');
    const are = js(() =>
      [ ...document.querySelectorAll('main li') ]
        .filter((one) => one.querySelector('[data-card-does]'))
        .map((one) => Math.round(one.getBoundingClientRect().height)),
    );
    const cut = js(() => document.documentElement.scrollWidth - innerWidth);
    check(
      `${ scheme }, ${ wide } px: the line changes no card's height, and nothing is cut`,
      cut <= 0 && were.split(',').every((one) => are.includes(Number(one))),
      { are, cut, were },
    );
  }
  js(() => scrollTo(0, 0));
  js(() =>
    document.querySelector('[aria-label="delete broken"]').scrollIntoView(),
  );
  js(() => document.querySelector('[aria-label="delete here"]').click());
  await until(seen, (now) => now.undo.length > 0);
  const offer = js(() => {
    scrollTo(0, 0);
    const { bottom, top } = document
      .querySelector('[data-undo] li')
      .getBoundingClientRect();

    return {
      bottom,
      high:   innerHeight,
      isLong: document.documentElement.scrollHeight > innerHeight,
      top,
    };
  });
  check(
    'the undo line stands in the window over a list that is longer',
    offer.isLong && offer.top > 0 && offer.bottom <= offer.high,
    offer,
  );
  undo();
  js(() =>
    [ ...document.querySelectorAll('main li button') ]
      .find((one) => one.innerText.includes('new blueprint'))
      .click(),
  );
  type('a-name');
  const typing = await until(seen, ({ names: all }) => all.includes('here'));
  await rest(200);
  const line2 = js(() => document.activeElement.value);
  check(
    'he types a new name while an undo is on its way: his line keeps the focus and his words',
    typing.names.includes('here') && line2 === 'a-name',
    { line2, typing },
  );

  // the last one of all
  for (const { name } of await call(''))
    if (![ 'broken', 'linked', 'zoo' ].includes(name))
      await call(`/${ name }/delete`, {});

  for (const name of [ 'broken', 'linked' ]) unlinkSync(fileOf(name));
  js(() => localStorage.clear());
  await list();
  js(() => document.querySelector('[aria-label="delete zoo"]').focus());
  ab('press', 'Enter');
  await until(seen, ({ field }) => field === 'undo: zoo is deleted');
  js(() => document.querySelector('a[href="/"]').click());
  await until(
    () => js(() => location.pathname),
    (path) => path === '/',
  );
  const elsewhere = await until(seen, (now) => now.undo.length > 0);
  js(() => history.back());
  await until(
    () => js(() => location.pathname),
    (path) => path === '/blueprint',
  );
  const here = await seen();
  check(
    'the undo line on another page takes no focus',
    elsewhere.undo.at(-1) === 'zoo is deleted undo' &&
      !elsewhere.field.startsWith('undo') &&
      !here.field.startsWith('undo'),
    { elsewhere, here },
  );
  undo();
  await until(seen, ({ field }) => field === 'zoo');
  js(() => document.querySelector('[aria-label="delete zoo"]').focus());
  ab('press', 'Enter');
  await until(seen, ({ field }) => field === 'undo: zoo is deleted');
  await rest(10_000);
  const none = await until(seen, (now) => now.undo.length === 0);
  check(
    'with no card left the focus goes on to «new blueprint»',
    none.names.length === 0 && none.field.trim() === 'new blueprint',
    none,
  );

  // a later drawing gets the name while the other browser still has a press and words for the one before
  const draw = (words) =>
    call('', {
      draw: `box one: ${ words } one\nbox two: ${ words } two`,
      name: 'oak',
      repo: 'frame',
    });
  await draw('old');
  other('open', `${ url }/blueprint/oak/b1`);
  await until(otherSays, (says) => says.includes('old one'));
  other('network', 'route', '**/edit', '--abort');
  other('press', 'Backspace');
  await rest(500);
  await typedThere([ 'c', 'Enter' ], 'said before', 'oak/b2', 'old two');
  await typedThere([ 'Alt+Enter' ], ' typed before', 'oak/b2', 'old two');
  other('open', 'about:blank');
  await call('/oak/rename', { to: 'elm' });
  await draw('new');
  other('network', 'unroute');
  other('open', `${ url }/blueprint/oak/b2`);
  await until(otherSays, (says) => says.includes('new two'));
  await rest(1500);
  const onNew = otherSays();
  const parts = (await call('/oak')).parts;
  other('open', `${ url }/blueprint`);
  const onList = await until(
    otherSays,
    (says) => says.includes('typed before') && says.includes('not done'),
  );
  check(
    'none of it lands on the later drawing or stands in it, and the list has all of it as of the one before',
    Object.keys(parts).length === 2 &&
      onNew.includes('new one') &&
      ![ 'said before', 'typed before', 'delete b1' ].some((words) =>
        onNew.includes(words),
      ) &&
      [
        'not saved in blueprint/oak (before)',
        'delete b1',
        'there is another oak by now',
        'said before',
        'old two typed before',
      ].every((words) => onList.includes(words)),
    { onList, onNew, parts },
  );
} finally {
  wait?.kill('SIGKILL');
  try {
    other('close');
  } catch (error) {
    console.error(error.message);
  }
  await close();
}
tally('blueprint-rename');
