/**
 * What still says a name from before the rename: `node blueprint-old-names.mjs <port>`.
 * The command by its old verb, an old link beside its new one, Back over an old
 * address, and a press sent by a page of the build before. All in its own temp
 * folder; and a note half typed on the page of the build after this one, for the
 * way back. Exit 1 on a miss. It goes with the old names, `wire/old-names.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';

const { ab, check, close, js, rest, root, serve, tally, until, url, vellum } =
  await openRoom({
    designs: {
      shop: {
        'Front.dc.html': [ 1440, 900, '<!doctype html><h1 id="top">Front</h1>' ],
        'Shelf.dc.html': [
          800,
          600,
          '<!doctype html><h1>Shelf</h1><p id="decision-60">a door</p>',
        ],
      },
    },
  });
const command = (...args) => vellum(args, '', url);
const post = (path, body) =>
  fetch(`${ url }${ path }`, {
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });

/** where he is and what he sees there, once it stands still */
const seen = async () => {
  const now = () =>
    js(() => ({
      path: `${ location.pathname }${ location.search }${ location.hash }`,
      view: document.querySelector(
        '.react-flow__viewport, .react-transform-component',
      )?.style.transform,
      words: document.body.innerText,
    }));
  let last = JSON.stringify(await now());
  const isStill = (one) => {
    const said = JSON.stringify(one);
    const isSame = said === last;
    last = said;

    // a screen says so till its picture is there
    const isDrawn = !one.words.includes('screen of a design');

    return isSame && isDrawn && one.words.trim() !== '';
  };
  await rest(400);

  return until(now, isStill, 8000);
};
const opened = (path) => {
  ab('open', `${ url }${ path }`);

  return seen();
};

try {
  writeFileSync(
    join(root, 'designs/shop/asks.json'),
    JSON.stringify({
      asks: [
        {
          id:       'ask-1',
          kind:     'pick',
          options:  [ 'dark', 'light' ],
          question: 'which head?',
          screen:   'Shelf.dc.html',
        },
        {
          id:       'decision-60',
          kind:     'pick',
          options:  [ 'yes', 'no' ],
          question: 'a door here?',
          screen:   'Shelf.dc.html',
        },
      ],
      round:   1,
      screens: 'takes',
    }),
  );
  await serve();

  // the command as an agent of the old habit writes it
  const made = [
    await command('canvas', 'map', 'new', 'frame'),
    await command('canvas', 'map', 'add', 'section', '0,0', 'the shop'),
    await command('canvas', 'map', 'add', 'box', '900,40', 'the till'),
    await command(
      'canvas',
      'map',
      'add',
      'board',
      '0,900',
      '--board',
      'shop/Front.dc.html',
    ),
  ];
  const list = await command('blueprint', 'map');
  check(
    'the old verb runs, with the old kind and flag, and each time says the new words beside its answer',
    made.every(
      ({ code, err, out }) =>
        code === 0 &&
        err.includes('«canvas» is «blueprint» now') &&
        !out.includes('canvas'),
    ) &&
      list.code === 0 &&
      !list.err.includes('«') &&
      list.out.includes('the till') &&
      list.out.includes('shop/Front.dc.html'),
    { list, made },
  );
  const [ , section, box ] = made.map(({ out }) => /^[a-z]\d+/u.exec(out)?.[ 0 ]);

  const pressed = await post('/api/canvases/map/comments', {
    by:     'dima',
    writes: [
      {
        id:   'said-1',
        kind: 'open',
        spot: { part: box },
        text: 'said by an old page',
      },
    ],
  });
  const told = await command('blueprint', 'map', 'comments', '--as', 'clio');
  check(
    'a press sent by a page of the build before lands on the same drawing',
    pressed.status === 200 && told.out.includes('said by an old page'),
    { answer: await pressed.text(), told },
  );

  for (const [ old, now ] of [
    [ '/canvas', '/blueprint' ],
    [ '/canvas/map', '/blueprint/map' ],
    [ `/canvas/map/${ section }`, `/blueprint/map/${ section }` ],
    [ `/canvas/map/${ box }`, `/blueprint/map/${ box }` ],
    [ '/canvas/map/comments', '/blueprint/map/comments' ],
    [ '/canvas/map/comment/1#here', '/blueprint/map/comment/1#here' ],
    [ '/shop/board/Shelf', '/shop/screen/Shelf' ],
    [ '/shop/ask/1', '/shop/ask/1' ],
  ]) {
    const byNew = await opened(now);
    const byOld = await opened(old);
    check(
      `${ old } opens ${ now }, the same words on the same spot`,
      byNew.path === now &&
        (now === '/blueprint' || Boolean(byNew.view)) &&
        byNew.words.includes('said by an old page') ===
          now.includes('comment') &&
        JSON.stringify(byOld) === JSON.stringify(byNew),
      { byNew, byOld },
    );
  }

  // `/shop` goes on to the first decision that waits
  const came = await opened('/shop');
  js((path) => location.assign(path), `/canvas/map/${ box }`);
  const there = await seen();
  js(() => history.back());
  const back = await seen();
  check(
    'Back from an old link leads to where he came from',
    there.path === `/blueprint/map/${ box }` &&
      back.path === came.path &&
      came.path.startsWith('/shop'),
    { back, came, there },
  );

  // a tab whose history was made by the build before
  await opened('/shop');
  js(() => {
    history.pushState(null, '', '/shop/board/Shelf');
    history.pushState(null, '', '/shop');
  });
  js(() => history.back());
  const again = await seen();
  const straight = await opened('/shop/screen/Shelf');
  check(
    'Back onto an old address opens its page under the new one',
    again.path === '/shop/screen/Shelf' && again.view === straight.view,
    { again, straight },
  );

  // what the page of the build after this one keeps of a note he has not sent
  const later = JSON.parse(
    readFileSync(
      new URL(
        '../../../../server/old-names/browser-later.json',
        import.meta.url,
      ),
      'utf8',
    ),
  )[ 'unsaved-notes' ];
  const his = Object.values(JSON.parse(later)).find(
    ({ question }) => question === 'a door here?',
  ).text;
  js((notes) => localStorage.setItem('unsaved-notes', notes), later);
  const { path } = await opened('/shop/ask/60');
  const lines = await until(
    () =>
      js(() =>
        [ ...document.querySelectorAll('textarea') ].map(({ value }) => value),
      ),
    (all) => all.includes(his),
  );
  check(
    'a note half typed on a decision-60, by the page of the build after, stands in its line here, word for word',
    path.endsWith('/60') && lines.filter((one) => one === his).length === 1,
    { lines, path },
  );
} finally {
  await close();
}
tally('blueprint');
