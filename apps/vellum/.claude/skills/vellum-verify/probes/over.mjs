/**
 * In and out of what is open, and over to the other mode: `node over.mjs <port>`. All of the head but the name stands on one spot, in every
 * frame between too; `b` goes over and back from whatever is open, on a Ukrainian layout as well, and is a letter in a line.
 * In its own temp folder. Exit 1 on a miss.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';

const LONG = 'the-sleep-and-the-morning-of-the-whole-fleet';
const SHORT = 'sun';
const page = `<!doctype html><html><body style="margin:0;background:teal"><h1 id="ask-1" style="width:200px;margin-left:300px">one</h1><p id="ask-2" style="width:200px;margin-left:300px">two</p><b id="ask-3" style="position:absolute;top:0;left:600px;width:200px">three</b></body></html>`;
const room = await openRoom({
  designs: {
    [ LONG ]:  { 'one.dc.html': [ 1440, 900, page ] },
    [ SHORT ]: { 'one.dc.html': [ 1440, 900, page ] },
  },
});
const {
  ab,
  check,
  close,
  js,
  press,
  rest,
  root,
  serve,
  tally,
  until,
  url,
  vellum,
} = room;
const decisions = join(root, 'designs', LONG, 'decisions.json');
writeFileSync(
  decisions,
  JSON.stringify({
    ...JSON.parse(readFileSync(decisions, 'utf8')),
    decisions: [
      {
        id:        'ask-1',
        kind:      'pick',
        options:   [ 'yes', 'no' ],
        why:       'so',
        question:  'is it right?',
        recommend: 0,
        screen:    'one.dc.html',
      },
    ],
  }),
);

const PAGES = {
  '/':                        'designs',
  '/blueprint':               'blueprints',
  [ `/${ LONG }` ]:           'designs',
  [ `/blueprint/${ LONG }` ]: 'blueprints',
};
const SIZES = [
  [ 1440, 900 ],
  [ 1080, 800 ],
  [ 896, 800 ],
  [ 895, 800 ],
  [ 768, 800 ],
  [ 672, 800 ],
  [ 671, 800 ],
  [ 480, 844 ],
  [ 390, 844 ],
];
const go = async (path) => {
  ab('open', url + path);
  await until(
    () => js(() => document.querySelector('header') !== null),
    Boolean,
  );
  await rest(400);
};
const spotOf = (selector) =>
  js((what) => {
    const { height, width, x, y } = document
      .querySelector(what)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, selector);
const keyDown = (key) => ab('press', key);
const now = () => js(() => ({ at: location.pathname }));

try {
  await serve();
  const parts = 'box one: One\nbox two: Two\none -> two: goes\n';

  for (const name of [ LONG, SHORT ]) {
    const drawn = await vellum(
      [ 'blueprint', name, 'draw', 'frame', '-' ],
      parts,
    );
    if (drawn.code !== 0) throw new Error(drawn.err || drawn.out);
  }

  /** all of the head but the name, to the pixel */
  const spots = () =>
    js(() =>
      [
        'header > a',
        'header nav',
        'header nav [aria-label=designs]',
        'header nav [aria-label=blueprints]',
        'header nav kbd',
        'header [aria-label=keys]',
        'header [aria-label=settings]',
      ]
        .map((what) => {
          const box = document.querySelector(what)?.getBoundingClientRect();

          return box && [ box.x, box.y, box.width, box.height ].join(' ');
        })
        .join(' | '),
    );
  const stand = {};
  const names = [];

  for (const [ width, height ] of SIZES) {
    ab('set', 'viewport', String(width), String(height));
    const seenAt = {};

    for (const path of [
      ...Object.keys(PAGES),
      `/${ SHORT }`,
      `/blueprint/${ SHORT }`,
    ]) {
      await go(path);
      seenAt[ path ] = spots();
      const name = js(() => {
        const one = document.querySelector('header h1 a');
        if (!one) return null;
        const box = one.getBoundingClientRect();

        return {
          isCut: one.scrollWidth > one.clientWidth,
          isLast:
            box.x >=
            document
              .querySelector('header [aria-label=settings]')
              .getBoundingClientRect().right,
          height: box.height,
          width:  box.width,
        };
      });
      if (path.length > 12 || path.includes(SHORT)) {
        const isShort = path.includes(SHORT);
        if (
          !name?.isLast ||
          name.height > 30 ||
          name.width < 24 ||
          (isShort && name.isCut)
        )
          names.push({ name, path, width });
      }
    }
    if (new Set(Object.values(seenAt)).size > 1) stand[ width ] = seenAt;
  }
  check(
    'the mark, the two modes, their key, `?` and the gear stand on one spot of every page, to the pixel, at nine widths, with a short name, a long one, a round and none; the name goes last, on one line',
    Object.keys(stand).length === 0 && names.length === 0,
    stand,
    names,
  );

  ab('set', 'viewport', '1440', '900');
  await go(`/blueprint/${ SHORT }`);
  js(() => {
    window.heads = [];
    // slow enough for a page to be drawn before it has what it shows
    const { fetch: read } = window;
    window.fetch = async (...given) => {
      await new Promise((resolve) => {
        setTimeout(resolve, 250);
      });

      return read(...given);
    };
    const look = () => {
      const boxes = [
        ...document.querySelectorAll(
          [
            ' > a',
            ' nav',
            ' nav a',
            ' nav kbd',
            ' [aria-label=keys]',
            ' [aria-label=settings]',
          ]
            .map((one) => `header[data-over]${ one }`)
            .join(),
        ),
      ].map((one) => {
        const { width, x, y } = one.getBoundingClientRect();

        return `${ x } ${ y } ${ width }`;
      });
      window.heads.push(boxes.join(' | '));
      requestAnimationFrame(look);
    };
    look();
  });

  // a design from a drawing, and a drawing from its list: neither was read before
  for (const path of [ `/${ LONG }`, `/blueprint/${ LONG }` ]) {
    js((href) => {
      history.pushState(null, '', href);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    await until(now, ({ at }) => at.startsWith(path));
    await rest(900);
    keyDown('b');
    await rest(600);
  }
  const heads = js(() => [ window.heads.length, ...new Set(window.heads) ]);
  check(
    'in no frame on his way in and out does the head go or move',
    heads.length === 2 && heads[ 0 ] > 20,
    heads,
  );

  /** `b` on whatever is open: there on one layout, and back on the other */
  const over = {};
  const pressB = (isUkrainian, more = {}) =>
    js(
      ({ key, ...signs }) => {
        (document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles:    true,
            cancelable: true,
            code:       'KeyB',
            key,
            ...signs,
          }),
        );
      },
      { key: isUkrainian ? 'и' : 'b', ...more },
    );

  for (const [ name, path, first, isUkrainian ] of [
    [ 'designs', '/' ],
    [ 'blueprints', '/blueprint' ],
    [ 'a design', `/${ LONG }` ],
    [ 'a drawing', `/blueprint/${ LONG }` ],
    [ 'a picked part', `/blueprint/${ LONG }/b1` ],
    [ 'the settings', `/${ LONG }`, ',' ],
    [ 'the settings on a drawing', `/blueprint/${ LONG }`, ',' ],
    [ 'the keys', `/blueprint/${ LONG }`, '?' ],
    [ 'the pointer', `/${ LONG }`, 'c' ],
    [ 'a tool', `/blueprint/${ LONG }`, 'r' ],
    [ 'a drawing, Ukrainian', `/blueprint/${ LONG }`, undefined, true ],
    [ 'the settings, Ukrainian', `/${ LONG }`, ',', true ],
  ]) {
    await go(path);
    if (first) keyDown(first);
    await rest(300);
    const [ there, back ] = path.startsWith('/blueprint')
      ? [ '/', '/blueprint' ]
      : [ '/blueprint', '/' ];
    const was = now().at;

    // with a sign held it is the browser's
    for (const more of [ 'altKey', 'ctrlKey', 'metaKey', 'repeat' ])
      pressB(isUkrainian, { [ more ]: true });
    const isStill = now().at === was;
    pressB(isUkrainian);
    const one = await until(now, ({ at }) => at === there);
    pressB(!isUkrainian);
    const two = await until(now, ({ at }) => at === back);
    if (!isStill || one.at !== there || two.at !== back)
      over[ name ] = {
        isStill,
        one: one.at,
        two: two.at,
        was,
      };
  }
  check(
    '`b` goes over to the other list and back from every page, whatever is open on it, on a Ukrainian layout too; held down, or with ⌘, ⌥ or ⌃, it goes nowhere',
    Object.keys(over).length === 0,
    over,
  );

  await go(`/${ LONG }`);
  const live = () =>
    js(() => document.querySelector('.lens-screen-live') !== null);
  await until(
    () => js(() => document.querySelector('[data-screen] > button') !== null),
    Boolean,
  );
  await rest(700);
  press(spotOf('[data-screen] > button'));
  const isLive = await until(live, Boolean);
  await rest(500);
  keyDown('b');
  const fromLive = await until(now, ({ at }) => at === '/blueprint');
  check(
    '`b` goes over from inside a screen that runs',
    isLive && fromLive.at === '/blueprint',
    isLive,
    fromLive,
  );

  const typedB = {};

  for (const [ name, path, selector, opens ] of [
    [ 'an answer', `/${ LONG }/decision/1`, 'aside textarea' ],
    [
      'the name of a part',
      `/blueprint/${ LONG }/b1`,
      '.drawing textarea',
      'Enter',
    ],
  ]) {
    await go(path);
    if (opens) keyDown(opens);
    await until(
      () => js((what) => document.querySelector(what) !== null, selector),
      Boolean,
    );
    js((what) => document.querySelector(what).focus(), selector);
    const { at } = now();
    keyDown('b');
    await rest(200);
    const line = js(() => document.activeElement?.value ?? null);
    if (now().at !== at || !line?.includes('b')) typedB[ name ] = { at, line };
  }
  check('in a line `b` is a letter', Object.keys(typedB).length === 0, typedB);

  /** an end of the arrow moved by keys and not kept yet, and then he leaves */
  const leftBy = {};

  for (const [ way, name ] of [
    [ 'key', SHORT ],
    [ 'mouse', LONG ],
  ]) {
    await go(`/blueprint/${ name }/b1`);
    js(() => document.querySelector('[data-drawing]').focus());

    for (const key of [ 'Tab', 'Tab', 'Alt+ArrowDown' ]) {
      keyDown(key);
      await rest(150);
    }
    if (way === 'key') keyDown('b');
    else press(spotOf('header nav [aria-label=designs]'));
    await until(now, ({ at }) => at === '/');
    leftBy[ way ] = await until(
      () =>
        /"fromAt": ?"[^"]*"/u.exec(
          readFileSync(room.fileOf(name), 'utf8'),
        )?.[ 0 ],
      Boolean,
    );
    await rest(300);
    const log = readFileSync(
      join(root, 'data', 'blueprints', 'frame', name, 'edits.jsonl'),
      'utf8',
    );
    leftBy[ way ] += `, ${ log.split('"part":"a1","set"').length - 1 } sent`;
  }
  check(
    'an end of an arrow he moved by keys and had not kept is kept as he goes over, by `b` as by a press on the switch',
    /^"fromAt.*, 1 sent$/u.test(leftBy.key) && leftBy.key === leftBy.mouse,
    leftBy,
  );

  await go(`/blueprint/${ SHORT }/b1`);
  const before = readFileSync(room.fileOf(SHORT), 'utf8');
  keyDown('Alt+ArrowDown');
  keyDown('b');
  await until(now, ({ at }) => at === '/');
  check(
    'an edit he made just before `b` is in the file',
    await until(
      () => readFileSync(room.fileOf(SHORT), 'utf8') !== before,
      Boolean,
    ),
  );
} finally {
  await close();
}
tally('over');
