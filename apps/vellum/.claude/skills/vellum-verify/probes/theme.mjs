/**
 * The theme he sets: `node theme.mjs <port>`. The gear stands in the head of every page and holds three choices, by mouse
 * and by keys; with the Mac on light and «dark» set, each page, another tab, a screen's picture and the page before its script runs
 * are dark; «system» follows it again. In its own temp folder. Exit 1 on a miss.
 */
import { openHandRoom } from './hand-room.mjs';

const room = await openHandRoom();
const { ab, check, hand, open, rest, url } = room;
/** as he sees it, by what the desk is painted with */
const looks = () => {
  const lightOf = (color) => {
    const pen = document.createElement('canvas').getContext('2d');
    pen.fillStyle = color;
    pen.fillRect(0, 0, 1, 1);

    return pen.getImageData(0, 0, 1, 1).data[ 0 ];
  };
  const desk = getComputedStyle(document.body).backgroundColor;

  return {
    isDark:   lightOf(desk) < 90,
    pictures: [ ...document.querySelectorAll('.react-flow__node img') ].map(
      ({ src }) => /(?<theme>dark|light)\.png/u.exec(src)?.groups.theme,
    ),
    stored: localStorage.getItem('vellum:theme'),
  };
};
const inTab = (read, ...given) =>
  JSON.parse(
    JSON.parse(
      ab(
        'eval',
        `(() => JSON.stringify((${ read })(...${ JSON.stringify(given) }) ?? null))()`,
      ),
    ),
  );
const until = async (read, isWanted, tries = 40) => {
  let value = await read();

  for (let one = 0; one < tries && !isWanted(value); one += 1) {
    await rest(150);
    value = await read();
  }

  return value;
};
const press = async (key, modifiers = 0) => {
  await hand.key(
    'keyDown',
    key,
    modifiers,
    key === 'Enter' ? { text: '\r' } : {},
  );
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const gear = () =>
  inTab(() => {
    const one = document.querySelector('header [aria-label=settings]');
    const { height, width, x, y } = one?.getBoundingClientRect() ?? {};

    return one && { at: [ x + width / 2, y + height / 2 ], x, right: x + width };
  });
const card = () =>
  inTab(() => {
    const one = document.querySelector('[data-slot=popover-content]');
    if (!one) return undefined;
    const { bottom, left, right, top } = one.getBoundingClientRect();

    return {
      buttons: Object.fromEntries(
        [ ...one.querySelectorAll('button') ].map((button) => {
          const { height, width, x, y } = button.getBoundingClientRect();

          return [ button.innerText, [ x + width / 2, y + height / 2 ]];
        }),
      ),
      isOn: [ ...one.querySelectorAll('[aria-pressed=true]') ]
        .map(({ innerText }) => innerText)
        .join(),
      isWhole:
        left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight,
      size: [ right - left, bottom - top ],
    };
  });
const click = async (at) => {
  await hand.down(at);
  await hand.up();
  await hand.frame();
  await rest(200);
};
const pick = async (name) => {
  await click((await gear()).at);
  const { buttons } = await until(card, Boolean);
  await click(buttons[ name ]);
  await press('Escape');
};
/** a picture is there once the server took it */
const pictured = () =>
  until(
    () => inTab(looks),
    ({ pictures }) => pictures.length > 0,
    120,
  );

const run = async () => {
  ab('set', 'media', 'light');
  // the script of the page never comes: what is painted first is painted by the head alone
  ab('network', 'route', '**/assets/*.js', '--abort');
  ab('open', `${ url }/blueprint/map`);
  const bare = [ 'dark', 'light', '' ].map((theme) => {
    inTab((text) => localStorage.setItem('vellum:theme', text), theme);
    ab('reload');

    return inTab(looks).isDark;
  });
  const isBare = inTab(
    () => document.querySelector('#root').childElementCount === 0,
  );
  // a word nobody set is no choice, here as in the page itself
  ab('set', 'media', 'dark');
  inTab(() => localStorage.setItem('vellum:theme', 'sepia'));
  ab('reload');
  const isOdd = inTab(looks).isDark;
  inTab(() => localStorage.removeItem('vellum:theme'));
  ab('set', 'media', 'light');
  ab('network', 'unroute');
  check(
    'the first paint after a reload is as he set it, before any script of the page',
    isBare && isOdd && bare.join() === 'true,false,false',
    { bare, isBare, isOdd },
  );
  await open();
  const before = await pictured();
  check('with nothing set it is as the Mac is', !before.isDark, before);
  await click((await gear()).at);
  const shown = await until(card, Boolean);
  check(
    'the gear opens a card with the three, the one it is by marked, whole in the window',
    shown?.isOn === 'system' &&
      Object.keys(shown.buttons).join() === 'system,light,dark' &&
      shown.isWhole,
    shown,
  );
  await click(shown.buttons.dark);
  const dark = await until(
    () => inTab(looks),
    ({ isDark }) => isDark,
  );
  check(
    '«dark» shows at once, the card still open',
    dark.isDark && (await card())?.isOn === 'dark',
    dark,
  );
  await press('Escape');
  check('esc puts it away', !(await until(card, (one) => !one)));
  const pictures = await until(
    () => inTab(looks),
    (now) =>
      now.pictures.length > 0 && now.pictures.every((one) => one === 'dark'),
    120,
  );
  check(
    'the picture of a screen is the dark one too',
    pictures.pictures.length > 0 &&
      pictures.pictures.every((one) => one === 'dark'),
    pictures,
  );

  for (const [ name, path ] of [
    [ 'designs', '/' ],
    [ 'blueprints', '/blueprint' ],
    [ 'lens', '/own' ],
  ])
    for (const width of [ 1440, 390 ]) {
      ab('set', 'viewport', String(width), '900');
      ab('open', `${ url }${ path }`);
      const now = await until(() => gear(), Boolean);
      const is = inTab(looks);
      check(
        `${ name } at ${ width } px is dark, with the gear in its head`,
        is.isDark && now?.right <= width,
        { is, now },
      );
    }
  ab('set', 'viewport', '1440', '900');

  await open();
  await hand.send('Page.enable');
  const { identifier } = await hand.send(
    'Page.addScriptToEvaluateOnNewDocument',
    {
      source:
        "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } })",
    },
  );
  const blocked = [];

  for (const path of [ '/', '/blueprint' ]) {
    await hand.send('Page.navigate', { url: `${ url }${ path }` });
    const now = await until(
      () =>
        hand.js(() => ({
          hasGear: !!document.querySelector('header [aria-label=settings]'),
          isLost:  document.body.innerText.includes('stopped drawing'),
        })),
      ({ hasGear, isLost }) => hasGear || isLost,
    );
    await hand.js(() =>
      document.querySelector('header [aria-label=settings]')?.click(),
    );
    await rest(200);
    await hand.js(() =>
      [ ...document.querySelectorAll('[data-slot=popover-content] button') ]
        .find(({ innerText }) => innerText === 'light')
        ?.click(),
    );
    await rest(200);
    blocked.push({
      ...now,
      isLight: await hand.js(
        () => !document.documentElement.classList.contains('dark'),
      ),
      path,
    });
  }
  await hand.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  check(
    'with the browser\u2019s storage blocked both lists still draw, and a theme picked there holds in its tab',
    blocked.every(
      ({ hasGear, isLight, isLost }) => hasGear && isLight && !isLost,
    ),
    blocked,
  );

  // two tabs: one is told, the other follows
  await open();
  ab('tab', 'new', `${ url }/blueprint`);
  const there = await until(
    () => inTab(looks),
    ({ isDark }) => isDark,
  );
  inTab(() => document.querySelector('header [aria-label=settings]').click());
  await until(card, Boolean);
  inTab(() =>
    [ ...document.querySelectorAll('[data-slot=popover-content] button') ]
      .find(({ innerText }) => innerText === 'light')
      .click(),
  );
  const other = await until(
    () => inTab(looks),
    ({ isDark }) => !isDark,
  );
  ab('tab', 't1');
  const first = await until(
    () => inTab(looks),
    ({ isDark }) => !isDark,
  );
  ab('tab', 't2');
  ab('tab', 'close');
  check(
    'a new tab opens dark, and one press there turns both light',
    there.isDark && !other.isDark && !first.isDark,
    { first, other, there },
  );

  await open();
  await pick('system');
  ab('set', 'media', 'dark');
  const back = await until(
    () => inTab(looks),
    ({ isDark }) => isDark,
  );
  ab('set', 'media', 'light');
  const again = await until(
    () => inTab(looks),
    ({ isDark }) => !isDark,
  );
  check('«system» follows it again, both ways', back.isDark && !again.isDark, {
    again,
    back,
  });

  // the word it was before 29 Dec, which his browser may keep
  inTab(() => localStorage.setItem('vellum:theme', 'by the Mac'));
  await open();
  await click((await gear()).at);
  const kept = await until(card, Boolean);
  ab('set', 'media', 'dark');
  const dusk = await until(
    () => inTab(looks),
    ({ isDark }) => isDark,
  );
  ab('set', 'media', 'light');
  await until(
    () => inTab(looks),
    ({ isDark }) => !isDark,
  );
  await press('Escape');
  check(
    'a browser that kept «by the Mac» shows «system» and follows it',
    kept?.isOn === 'system' && dusk.isDark,
    { dusk, kept },
  );

  // with no mouse
  inTab(() => document.querySelector('header [aria-label=settings]').focus());
  await press('Enter');
  await until(card, Boolean);
  const inside = inTab(() => document.activeElement?.innerText);
  await press('ArrowRight');
  await press('ArrowRight');
  await press('Enter');
  const byKeys = await until(
    () => inTab(looks),
    ({ isDark }) => isDark,
  );
  await press('Escape');
  await rest(200);
  const isBack = inTab(() => document.activeElement?.ariaLabel === 'settings');
  check(
    'by keys alone: in, along, picked, and back on the gear',
    byKeys.isDark && isBack,
    { byKeys, inside, isBack },
  );
};
try {
  await run();
} finally {
  await room.close();
}
room.tally('theme');
