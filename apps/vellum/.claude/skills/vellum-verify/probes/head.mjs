/**
 * The one head of every page: `node head.mjs <port>`. A design, a drawing and the two lists, wide and at 390 px: the same corner, the mode he is
 * in marked, no button under another, with a long name and the comment pointer on; the other mode and Back; `?` on the lists; `d` and `m`.
 * In its own temp folder. Exit 1 on a miss.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';

const LONG = 'the-sleep-and-the-morning-of-the-whole-fleet';
const page = `<!doctype html><html><body style="margin:0;background:teal"><h1 id="ask-1" style="width:200px;margin-left:300px">one</h1><p id="ask-2" style="width:200px;margin-left:300px">two</p><b id="ask-3" style="position:absolute;top:0;left:600px;width:200px">three</b></body></html>`;
const room = await openRoom({
  designs: { [ LONG ]: { 'one.dc.html': [ 1440, 900, page ] } },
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
const decision = (id) => ({
  id,
  kind:      'pick',
  options:   [ 'yes', 'no' ],
  why:       'so',
  question:  `is ${ id } right?`,
  recommend: 0,
  screen:    'one.dc.html',
});
writeFileSync(
  decisions,
  JSON.stringify({
    ...JSON.parse(readFileSync(decisions, 'utf8')),
    decisions: [ decision('ask-1'), decision('ask-2'), decision('ask-3') ],
  }),
);

const PAGES = {
  '/':                        'designs',
  '/blueprint':               'blueprints',
  [ `/${ LONG }` ]:           'designs',
  [ `/blueprint/${ LONG }` ]: 'blueprints',
};
/** a design he came to from a drawing: the way back stands under the head */
const BACK = 'back to a drawing';
const SIZES = [
  [ 1440, 900 ],
  [ 1100, 800 ],
  [ 1030, 800 ],
  [ 896, 800 ],
  [ 800, 800 ],
  [ 700, 800 ],
  [ 672, 800 ],
  [ 390, 844 ],
];
/** the head as he sees it, and each button in sight that something else lies over at its middle */
const head = () =>
  js(() => {
    const one = document.querySelector('main > header, main header.slab');
    if (!one) return null;
    const { bottom, right, x, y } = one.getBoundingClientRect();
    const boxes = [
      ...document.querySelectorAll(
        '[data-over]:not(header) > *, [role=toolbar], .lens-map, a[title^="back to"]',
      ),
    ].map((other) => other.getBoundingClientRect());

    return {
      at:      [ x, y ],
      covered: [ ...one.querySelectorAll('a, button') ]
        .filter((button) => {
          const box = button.getBoundingClientRect();
          const top = document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          );

          return box.width < 20 || !button.contains(top);
        })
        .map((button) => button.getAttribute('aria-label') ?? button.innerText),
      back: (() => {
        const back = document.querySelector('a[title^="back to"]');
        const box = back?.getBoundingClientRect();

        return (
          box &&
          back.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          )
        );
      })(),
      current: [ ...one.querySelectorAll('nav [aria-current]') ].map((mode) =>
        mode.getAttribute('aria-label'),
      ),
      isWhole:   right <= innerWidth,
      isSharp:   document.documentElement.scrollWidth <= innerWidth,
      isMapFree: [
        ...document.querySelectorAll('[data-over]:not(header) > *'),
      ].every((other) => {
        const map = document
          .querySelector('.lens-map')
          ?.getBoundingClientRect();
        const box = other.getBoundingClientRect();

        return (
          !map ||
          map.width === 0 ||
          box.x >= map.right ||
          box.right <= map.x ||
          box.y >= map.bottom ||
          box.bottom <= map.y
        );
      }),
      modes:    one.querySelectorAll('nav a').length,
      overlaps: boxes.filter(
        (box) =>
          box.width > 0 &&
          box.x < right &&
          box.right > x &&
          box.y < bottom &&
          box.bottom > y,
      ).length,
      tools: [ 'keys', 'settings' ].every((name) =>
        one.querySelector(`[aria-label=${ name }]`),
      ),
    };
  });
const isGood = (seen, mode, back) =>
  seen !== null &&
  seen.back === back &&
  seen.at.join() === '12,12' &&
  seen.covered.length === 0 &&
  seen.current.join() === mode &&
  seen.isMapFree &&
  seen.isWhole &&
  seen.isSharp &&
  seen.modes === 2 &&
  seen.overlaps === 0 &&
  seen.tools;
const isDrawn = () => js(() => document.querySelector('header') !== null);
const go = async (path) => {
  ab('open', url + path);
  await until(isDrawn, Boolean);
  await rest(500);
};
const keyDown = (key) => ab('press', key);
const now = () =>
  js(() => ({
    at:   location.pathname,
    list: document.querySelector('[data-keys]')?.innerText ?? null,
    tab:
      document
        .querySelector('aside nav [aria-current]')
        ?.firstChild?.textContent.trim() ?? null,
  }));
/** the key a button says it has: in its hint, or drawn on it */
const keyOn = (selector) =>
  js((what) => {
    const button = document.querySelector(what);

    return (
      /\((\S)\)$/u.exec(button.title)?.[ 1 ] ??
      button.querySelector('kbd')?.textContent.trim()
    );
  }, selector);
/** what a button of the page's frame can change */
const around = () =>
  js(() =>
    [ 'aside', '[data-keys]', '[data-over] [aria-pressed=true]' ]
      .map((what) => document.querySelector(what) !== null)
      .join(' '),
  );
const ring = () =>
  js(() => {
    const one = document.querySelector('[data-ring]');
    if (!one) return null;
    const { height, width, x, y } = one.getBoundingClientRect();

    return { height, width, x, y };
  });
const spotOf = (selector) =>
  js((what) => {
    const { height, width, x, y } = document
      .querySelector(what)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, selector);

try {
  await serve();
  const parts = 'box one: One\nbox two: Two\none -> two: goes\n';
  const drawn = await vellum([ 'blueprint', LONG, 'draw', 'frame', '-' ], parts);
  if (drawn.code !== 0) throw new Error(drawn.err || drawn.out);
  // «list» has a number then
  const asked = await vellum([
    'blueprint',
    LONG,
    'comments',
    'open',
    '--as',
    'kit',
    'b1',
    'why here',
  ]);
  if (asked.code !== 0) throw new Error(asked.err || asked.out);

  const seen = [];

  for (const [ width, height ] of SIZES) {
    ab('set', 'viewport', String(width), String(height));

    for (const [ path, mode ] of [ ...Object.entries(PAGES), [ BACK, 'designs' ]]) {
      const back = path === BACK ? true : undefined;
      if (back) {
        await go(`/${ LONG }`);
        js((design) => {
          sessionStorage.setItem(
            'came-from',
            JSON.stringify({
              blueprint: design,
              comments:  3,
              design,
              part:      'b1',
            }),
          );
        }, LONG);
      }
      await go(back ? `/${ LONG }` : path);
      const plain = head();
      const isOpen = path.length > 12;
      if (isOpen) {
        keyDown('c');
        await rest(300);
      }
      const pointing = head();
      if (isOpen) {
        keyDown('p');
        await rest(300);
      }
      const away = head();
      if (isOpen) keyDown('p');
      keyDown('?');
      await rest(300);
      const isListOver = js(() => {
        const list = document.querySelector('[data-keys]');
        const { bottom, x } = list.getBoundingClientRect();

        return list.contains(document.elementFromPoint(x + 60, bottom - 8));
      });
      if (
        !isGood(plain, mode, back) ||
        !isGood(pointing, mode, back) ||
        !isGood(away, mode, back) ||
        !isListOver
      )
        seen.push({ away, isListOver, path, plain, pointing, width });
      if (back) js(() => sessionStorage.removeItem('came-from'));
    }
  }
  check(
    'the head stands in one corner of all four pages, whole and under nothing, at eight widths, with a long name, the panel put away or back, the way back to a drawing, and the comment pointer on; the list of keys lies over the panel, and «comment» off the map',
    seen.length === 0,
    seen,
  );

  ab('set', 'viewport', '1440', '900');
  const pressed = [];

  for (const path of [ `/${ LONG }`, `/blueprint/${ LONG }` ]) {
    await go(path);
    const { at } = now();
    keyDown('c');
    const [ x, y ] = spotOf('header h1');
    press([ x + 1, y - 21 ]);
    await rest(300);
    pressed.push(
      now().at === at &&
        js(() =>
          document.querySelector('[data-new-line], .drawing textarea'),
        ) === null,
    );
  }
  check(
    'with the pointer on, a press on the head starts no comment',
    pressed.every(Boolean),
    pressed,
  );

  const ways = [];

  for (const [ path, other, list ] of [
    [ `/${ LONG }`, 'blueprints', '/blueprint' ],
    [ `/blueprint/${ LONG }`, 'designs', '/' ],
  ]) {
    await go(path);
    const { at: from } = now();
    press(spotOf(`header nav [aria-label=${ other }]`));
    const there = await until(now, ({ at }) => at === list);
    js(() => history.back());
    const back = await until(now, ({ at }) => at === from);
    ways.push(there.at === list && back.at === from);
  }
  check(
    'the other mode is one press away, and Back leads to what was open',
    ways.every(Boolean),
    ways,
  );

  const lists = [];

  for (const path of [ '/', '/blueprint' ]) {
    await go(path);
    keyDown('?');
    const byKey = await until(now, ({ list }) => list !== null);
    keyDown('Escape');
    const gone = await until(now, ({ list }) => list === null);
    press(spotOf('header [aria-label=keys]'));
    const byHand = await until(now, ({ list }) => list !== null);
    press([ 700, 700 ]);
    const away = await until(now, ({ list }) => list === null);
    lists.push({
      away:   away.list,
      byHand: byHand.list,
      byKey:  byKey.list,
      gone:   gone.list,
    });
  }
  check(
    '`?` opens on both lists with what answers there, by its key and its button, and Esc or a press elsewhere puts it away',
    lists.every(
      ({ away, byHand, byKey, gone }) =>
        /\?[\s\S]*esc/u.test(byKey ?? '') &&
        byHand === byKey &&
        away === null &&
        gone === null,
    ),
    lists,
  );

  const geared = [];
  const gear = () =>
    js(() => ({
      focus:
        document.activeElement?.ariaLabel ?? document.activeElement?.tagName,
      isOpen:
        document.querySelector(
          '[data-slot=popover-content] [aria-label=theme]',
        ) !== null,
    }));
  const isGearOpen = ({ isOpen }) => isOpen;
  const isGearAway = ({ isOpen }) => !isOpen;

  for (const path of Object.keys(PAGES)) {
    await go(path);
    js(() => document.querySelector('header nav a').focus());
    const before = gear();
    keyDown(',');
    const byKey = await until(gear, isGearOpen);
    await rest(300);
    keyDown(',');
    const byKeyAgain = await until(gear, isGearAway);
    await rest(300);
    const after = gear();
    keyDown(',');
    await until(gear, isGearOpen);
    keyDown('Escape');
    const byEsc = await until(gear, isGearAway);
    press(spotOf('header [aria-label=settings]'));
    const byHand = await until(gear, isGearOpen);
    await rest(300);
    keyDown(',');
    const handThenKey = await until(gear, isGearAway);
    geared.push({
      after,
      before,
      is: [ byKey, byKeyAgain, byEsc, byHand, handThenKey ]
        .map(({ isOpen }) => isOpen)
        .join(),
      path,
    });
  }
  check(
    '`,` opens the settings on all four pages and closes them, by mouse opened too, and leaves the focus where it was',
    geared.every(
      ({ after, before, is }) =>
        is === 'true,false,false,true,false' && after.focus === before.focus,
    ),
    geared,
  );

  await go(`/${ LONG }/decision/1`);
  const lineOf = () => js(() => document.activeElement?.value ?? null);
  js(() => document.querySelector('aside textarea').focus());
  ab('keyboard', 'type', 'a, b');
  const typed = lineOf();
  check('in a line it is a comma', typed === 'a, b' && !gear().isOpen, typed);

  await go(`/${ LONG }/decision/1`);
  // from here on it stands at a zoom he can read
  keyDown('j');
  await until(now, ({ at }) => at.endsWith('/2'));
  await until(ring, Boolean);
  await rest(900);
  const frameY = () =>
    js(() => document.querySelector('iframe').getBoundingClientRect().y);
  const below = ring().y - frameY();
  keyDown('k');
  await until(now, ({ at }) => at.endsWith('/1'));
  await rest(900);
  // he pans until the second one lies under the head, and asks for it
  ab('mouse', 'move', '500', '600');

  for (let tries = 0; tries < 6; tries += 1) {
    const off = Math.round(frameY() + below - 26);
    if (Math.abs(off) < 6) break;
    ab('mouse', 'wheel', String(off), '0');
    await rest(400);
  }
  const under = frameY() + below;
  keyDown('j');
  await until(now, ({ at }) => at.endsWith('/2'));
  await rest(900);
  const shown = ring()?.y;
  check(
    'an element that lies under the head is brought out from there',
    under > 18 && under < 40 && shown >= 60,
    under,
    shown,
  );

  const narrow = [];
  /** the ring whole in the surface, and none of it under the head */
  const isFree = () =>
    js(() => {
      const box = document
        .querySelector('[data-ring]')
        ?.getBoundingClientRect();
      const over = document
        .querySelector('header[data-over]')
        .getBoundingClientRect();
      const room = document
        .querySelector('.react-transform-wrapper')
        .getBoundingClientRect();

      return (
        box !== undefined &&
        (box.y >= over.bottom || box.x >= over.right) &&
        box.bottom <= room.bottom &&
        box.right <= room.right &&
        box.x >= room.x
      );
    });

  for (const [ width, height ] of [
    [ 390, 844 ],
    [ 430, 932 ],
    [ 672, 800 ],
  ]) {
    ab('set', 'viewport', String(width), String(height));
    await go(`/${ LONG }/decision/3`);
    await until(isFree, Boolean);
    const byLink = isFree();
    const byKey = [];

    for (const key of [ 'k', 'j' ]) {
      keyDown(key);
      await rest(900);
      byKey.push(isFree());
    }
    if (!byLink || byKey.includes(false)) narrow.push({ byKey, byLink, width });
  }
  ab('set', 'viewport', '1440', '900');
  check(
    'in a narrow window an element at the top of its screen comes to rest below the head, by its link and by `j` and `k`',
    narrow.length === 0,
    narrow,
  );

  await go(`/${ LONG }`);
  const steps = {};
  const stood = {};

  for (const [ name, key ] of [
    [ 'm', 'm' ],
    [ 'm again', 'm' ],
    [ 'd', 'd' ],
    [ 'd again', 'd' ],
    [ 'away', 'p' ],
    [ 'd from away', 'd' ],
  ]) {
    keyDown(key);
    // a glide of the view is over by then
    await rest(900);
    const { at, tab } = now();
    stood[ name ] = js(() =>
      [
        history.length,
        document.querySelector('.react-transform-component').style.transform,
      ].join(' '),
    );
    steps[ name ] = `${ at.replace(`/${ LONG }`, '') } ${ tab }`;
  }
  check(
    '`m` and `d` do what a press on their tab does, a second press adds no step and moves nothing, and they bring back the panel',
    stood[ 'm again' ] === stood.m &&
      stood[ 'd again' ] === stood.d &&
      JSON.stringify(steps) ===
        JSON.stringify({
          m:             '/comments comments',
          'm again':     '/comments comments',
          d:             '/decision/1 decisions',
          'd again':     '/decision/1 decisions',
          away:          '/decision/1 null',
          'd from away': '/decision/1 decisions',
        }),
    steps,
    stood,
  );

  const told = [];

  for (const [ path, ...buttons ] of [
    [
      `/${ LONG }`,
      '[data-panel-fold]',
      '[data-panel-fold]',
      '[data-over] button[aria-pressed]',
      'header [aria-label=keys]',
    ],
    [ `/blueprint/${ LONG }`, '[data-panel-fold]', 'header [aria-label=keys]' ],
  ]) {
    await go(path);

    for (const [ at, button ] of buttons.entries()) {
      const before = around();
      const key = keyOn(button);
      press(spotOf(button));
      await rest(500);
      const byHand = around();
      // back to where it was, and the same by the key that stands on it; the panel is put away by hand first, then shown
      press(spotOf(button));
      await rest(500);
      keyDown(key);
      await rest(500);
      const byKey = around();
      if (byHand === before || byKey !== byHand)
        told.push({ at, before, button, byHand, byKey, key, path });
      if (buttons[ at + 1 ] !== button) {
        press(spotOf(button));
        await rest(500);
      }
    }
  }
  check(
    'the key that stands on a button does what the button does',
    told.length === 0,
    told,
  );

  await go(`/blueprint/${ LONG }`);
  const isBeside = () => js(() => document.querySelector('aside') !== null);
  keyDown('d');
  await rest(300);
  const byD = isBeside();
  keyDown('m');
  await rest(300);
  const byM = isBeside();
  keyDown('m');
  await rest(300);
  check(
    'on a drawing `m` opens the comments and `d` nothing',
    !byD && byM && isBeside(),
    byD,
    byM,
  );
} finally {
  await close();
}
tally('head');
