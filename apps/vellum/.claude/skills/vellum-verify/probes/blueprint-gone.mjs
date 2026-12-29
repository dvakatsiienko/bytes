/**
 * A design's screen that is gone from its design, and the way from a drawing to the
 * lens: `node blueprint-gone.mjs <port>`. A file taken away, a design taken away and a
 * server that never had the design, each over a restart; then all is back. A comment
 * on a screen, and «open in the lens». All in its own temp folder. Exit 1 on a miss.
 */
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';

const page = (name, high = 900) => [
  1440,
  high,
  `<!doctype html><html><body style="background:teal"><h1>${ name }</h1></body></html>`,
];
const {
  ab,
  call,
  check,
  close,
  inScreen,
  js,
  kill,
  press,
  rest,
  root,
  serve,
  tally,
  type,
  until,
  url,
} = await openRoom({
  designs: {
    other: { 'far.dc.html': page('far.dc.html') },
    own:   {
      'low.dc.html': page('low.dc.html', 420),
      'one.dc.html': page('one.dc.html'),
    },
  },
});
const designs = join(root, 'designs');
const TOKEN = 'zebra-0614';
const open = () => {
  ab('open', `${ url }/blueprint/map`);
};
/** each screen as the page shows it, by its id, and what stands round them */
const now = () =>
  js(() => ({
    arrows:  document.querySelectorAll('.react-flow__edge').length,
    screens: Object.fromEntries(
      [ ...document.querySelectorAll('.react-flow__node-screen') ].map((node) => {
        const image = node.querySelector('img');

        return [
          node.dataset.id,
          {
            at:      node.style.transform,
            gone:    /gone since \d+ \w+/u.exec(node.innerText)?.[ 0 ],
            picture: Boolean(image?.complete && image.naturalWidth > 0),
          },
        ];
      }),
    ),
    marks: document.querySelectorAll('[data-bubble]').length,
  }));
const all = (seen, is) => {
  const screens = Object.values(seen?.screens ?? {});

  return screens.length === 3 && screens.every(is);
};
const filesIn = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name))
    .toSorted();
const said = async () => call('/map/screens');

try {
  await serve();
  await call('', {
    draw: 'screen a own/one.dc.html: the first\nscreen b own/low.dc.html: a low one\nscreen c other/far.dc.html: of another design\na -> b\nb -> c\n',
    name: 'map',
    repo: 'frame',
  });
  // it reads the light pictures, and the Mac goes dark in the evening
  ab('set', 'media', 'light');
  ab('set', 'viewport', '1440', '900');
  open();
  const first = await until(now, (seen) => all(seen, ({ picture }) => picture));
  const before = filesIn(designs);

  // a comment by his hand: it holds to the whole part
  js(() =>
    dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'c' })),
  );
  const spot = js(() => {
    const { height, width, x, y } = document
      .querySelector('.react-flow__node[data-id="d1"]')
      .getBoundingClientRect();

    return [ x + width / 2, y + height * 0.7 ];
  });
  await rest(200);
  press(spot);
  await until(
    () => js(() => document.activeElement?.tagName),
    (tag) => tag === 'TEXTAREA',
  );
  type(TOKEN);
  js(() => document.activeElement.blur());
  const comments = async () => (await call('/map')).comments;
  const kept = await until(comments, (list) => list.length === 1);
  check(
    'a comment on a screen holds to its part',
    kept[ 0 ]?.spot?.part === 'd1' && kept[ 0 ]?.place.is === 'here',
    kept,
  );
  js(() =>
    dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
    ),
  );
  await rest(200);
  press(spot);
  const link = await until(
    () =>
      js(() =>
        [ ...document.querySelectorAll('.drawing a') ]
          .find((one) => one.innerText.includes('open in the lens'))
          ?.getAttribute('href'),
      ),
    Boolean,
  );
  js(() =>
    [ ...document.querySelectorAll('.drawing a') ]
      .find((one) => one.innerText.includes('open in the lens'))
      ?.click(),
  );
  const lens = await until(
    () =>
      js(() => ({
        frame: document.querySelector('#screen-one iframe')?.title,
        back:  [ ...document.querySelectorAll('main a') ]
          .find((one) => one.innerText.startsWith('back to'))
          ?.innerText.replaceAll(/\s+/gu, ' '),
        path: location.pathname,
      })),
    ({ frame }) => frame !== undefined,
  );
  await rest(500);
  const drawn = inScreen(
    '#screen-one iframe',
    () => document.querySelector('h1')?.innerText,
  );
  const covered = [];

  for (const wide of [ 390, 800, 1280, 1440 ]) {
    ab('set', 'viewport', String(wide), '900');
    await rest(400);
    covered.push(
      js(() => {
        const box = (one) => one.getBoundingClientRect();
        const back = box(
          [ ...document.querySelectorAll('main a') ].find((one) =>
            one.innerText.startsWith('back to'),
          ),
        );
        const over = box(document.querySelector('main [data-over]'));

        return (
          back.right > over.left &&
          back.bottom > over.top &&
          back.top < over.bottom
        );
      }),
    );
  }
  check(
    'the way back and «comment» stand clear of each other, on a phone too',
    covered.length === 4 && covered.every((is) => is === false),
    covered,
  );
  await rest(500);
  js(() =>
    [ ...document.querySelectorAll('main a') ]
      .find((one) => one.innerText.startsWith('back to'))
      ?.click(),
  );
  const home = await until(
    () => js(() => location.pathname),
    (path) => path === '/blueprint/map/d1',
  );
  check(
    'there it says how he gets back, and what is said on that screen in the drawing',
    lens.back === 'back to map 1 comment there' && home === '/blueprint/map/d1',
    lens.back,
    home,
  );
  const texts = [ ...filesIn(designs), ...filesIn(join(root, 'frame')) ];
  check(
    '«open in the lens» leads to that screen there, and no design and no repo holds a new file or a word of his',
    link === '/own/screen/one' &&
      lens.path === link &&
      drawn === 'one.dc.html' &&
      // vellum's own folder beside copied designs, with the key of its screens' addresses
      filesIn(designs)
        .filter((file) => !file.startsWith(join(designs, '.vellum')))
        .join() === before.join() &&
      filesIn(join(root, 'frame')).length === 1 &&
      !texts.some((file) => readFileSync(file, 'utf8').includes(TOKEN)),
    link,
    lens,
    texts,
  );

  ab('set', 'viewport', '700', '500');
  ab('open', `${ url }/blueprint/map/comment/1`);
  const cold = await until(
    () =>
      js(() => {
        const { left, right } =
          document
            .querySelector('.react-flow__node[data-id="d1"]')
            ?.getBoundingClientRect() ?? {};

        return {
          isOpen:
            document.querySelector('[data-bubble][aria-current]') !== null,
          left,
          right,
        };
      }),
    ({ isOpen }) => isOpen,
  );
  check(
    'the link of that comment, opened cold in a small window, has the screen in sight',
    cold.isOpen && cold.left >= 0 && cold.right <= 700,
    cold,
  );
  ab('set', 'viewport', '1440', '900');
  open();
  await until(now, (seen) => all(seen, ({ picture }) => picture));
  const away = join(root, 'away');
  mkdirSync(away);
  renameSync(join(designs, 'own/takes/one.dc.html'), join(away, 'one'));
  renameSync(join(designs, 'own/takes/low.dc.html'), join(away, 'low'));
  renameSync(join(designs, 'other'), join(away, 'other'));
  const isGone = ({ gone, picture }) => gone !== undefined && picture;
  const same = (seen) =>
    seen.arrows === 2 &&
    seen.marks === 1 &&
    Object.entries(seen.screens).every(
      ([ id, { at }]) => at === first.screens[ id ].at,
    );
  const gone = await until(now, (seen) => all(seen, isGone) && same(seen));
  check(
    'two files and a design that go: each screen keeps its picture, its place, its arrows and its comment, and says since when, with no reload',
    all(gone, isGone) && same(gone),
    first,
    gone,
  );
  const since = await said();
  // past the time in which a saved screen is taken anew
  await rest(15_000);
  const late = await said();
  check(
    'its last picture stays, and no picture is taken of a page that is gone',
    Object.keys(since).every(
      (id) => late[ id ].pictures.light === since[ id ].pictures.light,
    ),
    since,
    late,
  );
  await kill();
  await rest(1100);
  await serve();
  open();
  const again = await until(now, (seen) => all(seen, isGone) && same(seen));
  const sinceThen = await said();
  check(
    'and so after a restart, since the same moment',
    all(again, isGone) &&
      same(again) &&
      Object.keys(since).every((id) => since[ id ].since === sinceThen[ id ].since),
    since,
    sinceThen,
  );
  renameSync(join(away, 'one'), join(designs, 'own/takes/one.dc.html'));
  renameSync(join(away, 'low'), join(designs, 'own/takes/low.dc.html'));
  renameSync(join(away, 'other'), join(designs, 'other'));
  const isBack = ({ gone: is, picture }) => is === undefined && picture;
  const back = await until(now, (seen) => all(seen, isBack) && same(seen));
  check('each comes back by itself', all(back, isBack) && same(back), back);
  const old = (await said()).d3.pictures.light;
  cpSync(join(designs, 'other/takes'), join(designs, 'other/v2'), {
    recursive: true,
  });
  writeFileSync(
    join(designs, 'other/decisions.json'),
    JSON.stringify({ decisions: [], screens: 'v2', round: 2 }),
  );
  let moved = old;

  for (let tries = 0; tries < 60 && moved === old; tries += 1) {
    await rest(250);
    moved = (await said()).d3.pictures.light;
  }
  check(
    'a design that goes on in another folder gets its new picture',
    moved > old,
  );

  await kill();
  await rest(300);
  await serve({ VELLUM_DESIGNS: join(root, 'none') });
  open();
  const lacking = await until(now, (seen) => all(seen, isGone) && same(seen));
  await call('/map/edit', {
    does: 'add',
    id:   'x4',
    kind: 'screen',
    part: { screen: 'own/never.dc.html', text: 'never there' },
  });
  const never = Object.values(await said()).find(
    ({ pictures }) => Object.keys(pictures).length === 0,
  );
  check(
    'a server without the designs shows all three as gone, and one that never was there is not called so',
    all(lacking, isGone) && same(lacking) && never?.why && !never.since,
    lacking,
    never,
  );
} catch (error) {
  check(
    'the check itself ran to its end',
    false,
    String(error?.stack ?? error),
  );
} finally {
  await close();
}
tally('blueprint-gone');
