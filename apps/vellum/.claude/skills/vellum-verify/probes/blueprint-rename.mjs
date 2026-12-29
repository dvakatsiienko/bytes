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
  levelsKey,
  port,
  press,
  rest,
  root,
  serve,
  tally,
  type,
  until,
  url,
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
/** the ones he deleted, as the server tells them */
const deletedNow = async () =>
  (await fetch(`${ url }/api/deleted-blueprints`)).json();
const newLine = () =>
  js(() =>
    [ ...document.querySelectorAll('main li button') ]
      .find((one) => one.innerText.includes('new blueprint'))
      .click(),
  );
const undo = () =>
  js(() => document.querySelector('[data-undo] li:last-child button').click());

const waits = [];
/** an agent that waits on it; all it said so far */
const waitOn = (name) => {
  let says = '';
  const wait = spawn(
    process.execPath,
    [ 'cli/vellum.ts', 'blueprint', name, 'wait', '--as', 'clio' ],
    { cwd: app, env },
  );
  waits.push(wait);

  for (const stream of [ wait.stdout, wait.stderr ])
    stream.on('data', (data) => {
      says += data;
    });

  return () => says;
};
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
  const waitSays = waitOn('map');

  ab('set', 'viewport', '1440', '900');
  // the level is open in this browser
  ab('open', `${ url }/blueprint/map/s1`);
  await until(
    () => js(read),
    (words) => words.includes('a level'),
  );
  js(
    (key) =>
      localStorage.setItem(key, JSON.stringify({ drawing: 0, ids: [ 's1' ] })),
    await levelsKey('map'),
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
      js(
        (key) => JSON.parse(localStorage.getItem(key))?.ids.join(),
        await levelsKey('plan'),
      ) === 's1',
    { drawing, renamed },
  );
  const heard = await until(waitSays, (words) =>
    words.includes('no blueprint map'),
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
      !existsSync(storeOf('map')),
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
    over.field === 'zoo' && over.deleted.join() === '1 deleted',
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
  /** the archive, a card a line */
  const archive = () =>
    js(() =>
      [ ...document.querySelectorAll('[data-deleted] li') ].map((one) => ({
        field:  one.querySelector('input')?.value,
        says:   one.innerText.replace(/\s+/gu, ' ').trim(),
        shapes: one.querySelectorAll('svg rect').length,
        why:    one.querySelector('output')?.innerText ?? '',
      })),
    );
  const openArchive = async () => {
    await until(seen, ({ deleted }) => deleted.length > 0);
    js(() => document.querySelector('[data-deleted] > button').click());

    return until(archive, (cards) => cards.length > 0);
  };
  await list();
  newLine();
  type('map');
  await rest(100);
  const free = await seen();
  ab('press', 'Enter');
  const made = await until(
    () => js(() => location.pathname),
    (path) => path === '/blueprint/map',
  );
  const empty = readFileSync(fileOf('map'));
  await list();
  await openArchive();
  await does('recover', 'map');
  const asks = await until(archive, ([{ why }]) => why !== '');
  const line2 = await seen();
  ab('press', 'Enter');
  await rest(200);
  const stays = existsSync(fileOf('map')) && (await deletedNow()).length === 1;
  type('map-2');
  // the same button once more, as `⏎`
  await does('recover', 'map');
  const beside = await until(seen, ({ field }) => field === 'map-2');
  check(
    'its name is free at once: a new one takes it with no question, and «recover» asks a new name for the old one, which stands whole beside the new one',
    free.why === '' &&
      made === '/blueprint/map' &&
      asks[ 0 ].why === 'map is in frame already' &&
      line2.field === 'new name of map' &&
      stays &&
      beside.names.includes('map') &&
      beside.names.includes('map-2') &&
      beside.deleted.length === 0 &&
      beside.undo.some((one) => one.startsWith('map-2 is back')) &&
      readFileSync(fileOf('map-2')).equals(bytes) &&
      readFileSync(fileOf('map')).equals(empty) &&
      (await call('/map-2')).comments?.length === 1,
    { asks, beside, free, line2, made, stays },
  );
  await call('/map/delete', {});
  await call('/map-2/rename', { to: 'map' });

  for (const name of [ 'old', 'p1', 'p2', 'p3' ]) {
    put(name, DRAWING);
    await call(`/${ name }`);
    await call(`/${ name }/delete`, {});
  }
  const longAgo = new Date(Date.now() - 400 * 86_400_000);
  const { folder } = (await deletedNow()).find(({ name }) => name === 'old');
  utimesSync(join(storeOf(folder), 'deleted'), longAgo, longAgo);
  const year = String(longAgo.getFullYear());
  await list();
  const four = await until(seen, ({ deleted }) => deleted.length > 0);
  const cards = await openArchive();
  js(() => document.querySelector('[aria-label="recover p2"]').click());
  const three = await until(seen, ({ field }) => field === 'p2');
  const isSeen = js(() => {
    const card = document.activeElement.closest('li').getBoundingClientRect();
    const [ head, line ] = [ 'header', '[data-undo]' ].map((one) =>
      document.querySelector(one).getBoundingClientRect(),
    );

    return card.top >= head.bottom && card.bottom <= line.top;
  });
  check(
    'the deleted ones are one line with their number, that opens to each with its picture, its day and its repo, the last first, however long ago; «recover» there brings one',
    four.deleted.join() === '5 deleted' &&
      cards.map(({ says }) => says.split(' ')[ 0 ]).join() ===
        'p3,p2,p1,map,old' &&
      cards.every(({ says, shapes }) => shapes > 1 || says.startsWith('map')) &&
      cards.at(-1).says.includes(year) &&
      cards.every(({ says }) => says.includes(', in frame')) &&
      !cards[ 0 ].says.includes(year) &&
      three.deleted[ 0 ].startsWith('4 deleted') &&
      three.undo.some((one) => one.startsWith('p2 is back')) &&
      isSeen &&
      existsSync(fileOf('p2')),
    { cards, four, isSeen, three },
  );
  await does('delete', 'p2');
  const onceMore = await until(seen, ({ undo: lines }) =>
    lines.some((one) => one.startsWith('p2 is deleted')),
  );
  check(
    'deleted once more, nothing says that it is back',
    !onceMore.undo.some((one) => one.startsWith('p2 is back')),
    onceMore,
  );
  await until(archive, (all) => all.length === 3);
  undo();
  await until(seen, ({ names }) => names.includes('p2'));
  await call('/p2/delete', {});
  await list();
  await openArchive();
  await does('give back', 'p2');
  await until(seen, ({ undo: lines }) =>
    lines.some((one) => one.startsWith('p2 is back')),
  );
  js(() => document.querySelector('[aria-label="open: p2 is back"]').click());
  const led = await until(
    () => js(() => location.pathname),
    (path) => path !== '/',
  );
  check('and its line opens it', led === '/blueprint/p2', led);

  await list();
  await openArchive();
  await does('rename deleted', 'old');
  type('map');
  await rest(100);
  const [ takenThere ] = (await archive()).filter(({ field }) => field);
  js(() => document.activeElement.select());
  type('old-one');
  await does('rename deleted', 'old');
  const onIt = await until(
    seen,
    ({ field }) => field === 'rename deleted old-one',
  );
  const isInRepo = existsSync(fileOf('old-one'));
  await does('recover', 'old-one');
  const oldOne = await until(seen, ({ names }) => names.includes('old-one'));
  check(
    '«rename deleted» takes no name of a live one; with another it is in no repo, keeps the focus, and comes back whole under it',
    takenThere.why === 'map is in frame already' &&
      onIt.field === 'rename deleted old-one' &&
      !isInRepo &&
      oldOne.names.includes('old-one') &&
      readFileSync(fileOf('old-one'), 'utf8').includes('s1'),
    { isInRepo, oldOne, onIt, takenThere },
  );

  // a name that lands late, and a line that stands open already
  await list();
  await openArchive();
  await does('rename deleted', 'p1');
  type('p1-late');
  js(() => {
    document.activeElement.form.requestSubmit();
    document.querySelector('[aria-label="rename deleted p3"]').click();
  });
  await until(archive, (all) =>
    all.some(({ says }) => says.startsWith('p1-late')),
  );
  await rest(300);
  const onNext = await seen();
  check(
    'a rename that lands late takes him out of no other line',
    onNext.field === 'new name of p3',
    onNext,
  );
  ab('press', 'Escape');
  await does('rename deleted', 'p1-late');
  type('p1-last');
  js(() => {
    document.activeElement.form.requestSubmit();
    document.querySelector('a[href="/blueprint/p2"]').focus();
  });
  await until(seen, (now) =>
    now.undo.some((one) => one.includes('is p1-last now')),
  );
  await rest(300);
  const onCard = await seen();
  check(
    'and out of nothing else he went on to while his line stood open',
    onCard.field === 'p2',
    onCard,
  );

  // one of each repo under one name
  put('twin', { b1: box(0) });
  await call('/twin/delete', {});
  put('twin', DRAWING, 'bytes');
  await call('/twin/delete', {});
  await list();
  const twins = (await openArchive()).filter(({ says }) =>
    says.startsWith('twin'),
  );
  // the first is the last one deleted, of bytes
  await does('rename deleted', 'twin');
  type('twin-b');
  ab('press', 'Enter');
  const apart = await until(archive, (all) =>
    all.some(({ says }) => says.startsWith('twin-b')),
  );
  const onKey = await until(
    seen,
    ({ field }) => field === 'rename deleted twin-b',
  );
  await does('recover', 'twin');
  await until(seen, ({ names }) => names.includes('twin'));
  const alone = [ fileOf('twin'), fileOf('twin', 'bytes') ].map((path) =>
    existsSync(path),
  );
  js(() =>
    document
      .querySelector('[aria-label="undo: the deleted twin is twin-b now"]')
      .click(),
  );
  const refused = await until(seen, (now) =>
    now.undo.some((one) => one.includes('keeps its name')),
  );
  check(
    'two of one name say their hour and their repos; one takes another name alone, the focus stays on it, and the other comes back; an undo of that name is refused now, with why',
    twins
      .map(({ says }) => /, in (?<repo>\w+)/u.exec(says)?.groups.repo)
      .join() === 'bytes,frame' &&
      twins.every(({ says }) => /, \d{1,2}:\d\d/u.test(says)) &&
      apart.filter(({ says }) => says.startsWith('twin ')).length === 1 &&
      onKey.field === 'rename deleted twin-b' &&
      alone.join() === 'true,false' &&
      refused.undo.some((one) => one.includes('twin is in frame already')),
    { alone, apart, onKey, refused, twins },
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
    js(() => document.querySelector('[data-deleted] > button').click());
    await rest(200);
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
  const line3 = js(() => document.activeElement.value);
  check(
    'he types a new name while an undo is on its way: his line keeps the focus and his words',
    typing.names.includes('here') && line3 === 'a-name',
    { line3, typing },
  );

  // he takes a delete back after the name went to another one
  await list();
  await does('delete', 'p2');
  await until(
    seen,
    ({ names: all, undo: lines }) =>
      !all.includes('p2') && lines.some((one) => one.startsWith('p2 is')),
  );
  newLine();
  await until(
    () => js(() => document.activeElement.tagName),
    (tag) => tag === 'INPUT',
  );
  type('p2');
  ab('press', 'Enter');
  await until(
    () => js(() => location.pathname),
    (path) => path === '/blueprint/p2',
  );
  const fresh = readFileSync(fileOf('p2'));
  // no list of drawings stands there
  js(() => document.querySelector('a[href="/"]').click());
  await until(seen, ({ undo: lines }) => lines.length > 0);
  undo();
  const late2 = await until(seen, ({ field }) => field === 'new name of p2');
  type('p2-back');
  ab('press', 'Enter');
  const both = await until(seen, ({ field }) => field === 'p2-back');
  check(
    'the undo of a delete asks the same way once another one has the name, also from the list of designs',
    late2.deleted.length === 1 &&
      both.names.includes('p2') &&
      both.names.includes('p2-back') &&
      readFileSync(fileOf('p2')).equals(fresh) &&
      readFileSync(fileOf('p2-back'), 'utf8').includes('s1'),
    { both, late2 },
  );

  // «undo» the moment its line comes, before the page read its list again
  await list();
  js(() => {
    new MutationObserver((_, watch) => {
      const button = document.querySelector('[data-undo] li:last-child button');
      if (!button) return;
      watch.disconnect();
      button.click();
    }).observe(document.body, { childList: true, subtree: true });
    document.querySelector('[aria-label="delete here"]').click();
  });
  await rest(1500);
  const quick = await seen();
  check(
    'an undo pressed at once asks for no name',
    quick.names.includes('here') &&
      quick.deleted.every((one) => !one.includes('here')) &&
      existsSync(fileOf('here', 'bytes')),
    quick,
  );

  // a name no list shows: a branch took the file, and what was said on it is kept
  await call('', { draw: 'box one: x', name: 'away', repo: 'frame' });
  await call('/away/delete', {});
  await call('', { draw: 'box one: y', name: 'away', repo: 'frame' });
  unlinkSync(fileOf('away'));
  await list();
  if (!js(() => Boolean(document.querySelector('[data-deleted] ul'))))
    await openArchive();
  await does('recover', 'away');
  const held = await until(archive, (all) => all.some(({ why }) => why !== ''));
  type('away-2');
  ab('press', 'Enter');
  const freed = await until(seen, ({ field }) => field === 'away-2');
  check(
    'a name that only a branch’s drawing has is asked for the same way, with why',
    held.some(({ field, why }) => field === 'away' && why.includes('before')) &&
      freed.names.includes('away-2'),
    { freed, held },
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
  const oakSays = waitOn('oak');
  await until(oakSays, (words) => words.includes('waiting until dima calls'));
  const listens = async () => (await call('/oak')).listens;
  const heardOn = await until(listens, (is) => is === 'yes');
  await call('/oak/delete', {});
  await draw('new');
  await call('/oak/comments', {
    by:     'dima',
    writes: [
      { id: 'oc', kind: 'open', spot: { part: 'b1' }, text: 'on the new one' },
    ],
  });
  await call('/oak/send', {});
  const oldWait = await until(oakSays, (words) =>
    words.includes('another oak by now'),
  );
  // it goes on asking, for an undo may bring its own back
  await rest(1500);
  const onLater = await listens();
  const newWait = waitOn('oak');
  const newHears = await until(newWait, (words) =>
    words.includes('on the new one'),
  );
  check(
    'a `wait` of the deleted one says that there is another by now, hears no call on it and is no agent that listens to it; a new one does',
    heardOn === 'yes' &&
      onLater === 'no' &&
      oldWait.includes('another oak by now') &&
      !oakSays().includes('on the new one') &&
      newHears.includes('on the new one') &&
      (await listens()) === 'yes',
    { heardOn, newHears, oldWait: oakSays(), onLater },
  );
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
  for (const wait of waits) wait.kill('SIGKILL');
  try {
    other('close');
  } catch (error) {
    console.error(error.message);
  }
  await close();
}
tally('blueprint-rename');
