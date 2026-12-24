// way.mjs asks|comments <port> <job> <pid> <session> — the way through a round by real presses: the next one that waits, the keys
// after a click on a board, where the view goes, and a job's bare link. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!([ 'asks', 'comments' ].includes(part) && port && job && pid && session)) {
  console.error('way: asks|comments <port> <job> <pid> <session>');
  process.exit(2);
}
const {
  ab,
  check,
  inBoard,
  js,
  move,
  page,
  press,
  pressButton,
  rest,
  tally,
  type,
  until,
  view,
} = drive(port, job, session);

const path = () => js(() => location.pathname.split('/').slice(2).join('/'));
const at = (wanted) => until(path, (now) => now === wanted);
/** one press of a real key: it goes to whatever holds the keyboard, a board included */
const key = (name) => ab('press', name);
/** where the view is, and the ring in it, in px of the surface */
const seen = () =>
  js(() => {
    const surface = document
      .querySelector('.react-transform-wrapper')
      .getBoundingClientRect();
    const ring = document.querySelector('[data-ring]')?.getBoundingClientRect();
    const map = document.querySelector('.loupe-map')?.getBoundingClientRect();
    const zoom = Number(
      document
        .querySelector('.react-transform-component > div')
        .style.getPropertyValue('--zoom'),
    );

    return {
      isUnderMap: !!(
        ring &&
        map &&
        ring.left < map.right &&
        ring.bottom > map.top
      ),
      ring: ring && {
        bottom: surface.bottom - ring.bottom,
        left:   ring.left - surface.left,
        right:  surface.right - ring.right,
        top:    ring.top - surface.top,
      },
      zoom,
    };
  });
const isInSight = ({ isUnderMap, ring }) =>
  !!ring && !isUnderMap && Math.min(...Object.values(ring)) >= 16;
const settled = async () => {
  await rest(900);

  return seen();
};
const go = async (to) => {
  ab('open', `${ page }${ to }`);
  ab('wait', 'aside');
  await rest(2500);
};
const boardSpot = (name) =>
  js((wanted) => {
    const box = document
      .querySelector(`[data-board="${ wanted }"]`)
      .getBoundingClientRect();
    const surface = document
      .querySelector('.react-transform-wrapper')
      .getBoundingClientRect();

    return [
      (Math.max(box.left, surface.left) + Math.min(box.right, surface.right)) /
        2,
      (Math.max(box.top, surface.top) + Math.min(box.bottom, surface.bottom)) /
        2,
    ];
  }, name);

ab('set', 'viewport', '1440', '900');

const throughAsks = async () => {
  // a cold bare link, and the view it lands on
  await go('');
  let now = await seen();
  check(
    'a bare link lands on the first ask that waits, its element in sight and big enough to read',
    (await path()) === 'ask/1' &&
      isInSight(now) &&
      now.zoom >= 0.5 &&
      now.zoom <= 1,
    await path(),
    now,
  );

  // the first pick after a reload is one change, as the second is: by a press on the row, and by a key
  for (const how of [ 'a press', 'a key' ]) {
    await go('/ask/1');
    ab('reload');
    ab('wait', '[data-open]');
    js(() => {
      const openNow = () =>
        document.querySelector('[data-open]')?.dataset.ask ?? 'none';
      window.picks = { asks: [ openNow() ], paths: [ location.pathname ] };
      const look = () => {
        const { asks, paths } = window.picks;
        if (asks.at(-1) !== openNow()) asks.push(openNow());
        if (paths.at(-1) !== location.pathname) paths.push(location.pathname);
      };
      new MutationObserver(look).observe(document.body, {
        attributes: true,
        childList:  true,
        subtree:    true,
      });

      for (const name of [ 'pushState', 'replaceState' ]) {
        const change = history[ name ].bind(history);
        history[ name ] = (...given) => {
          change(...given);
          look();
        };
      }
    });

    for (const [ id, step ] of [
      [ 2, 'j' ],
      [ 1, 'k' ],
    ]) {
      if (how === 'a key') key(step);
      else
        press(
          js((ask) => {
            const { right, y } = document
              .querySelector(`[data-ask="ask-${ ask }"] [data-question]`)
              .getBoundingClientRect();

            return [ right - 24, y + 8 ];
          }, id),
        );
      await at(`ask/${ id }`);
      await rest(600);
    }
    const { asks: picked, paths } = js(() => window.picks);
    check(
      `after a reload the first ask he opens by ${ how } is one change, as the second is`,
      picked.join() === 'ask-1,ask-2,ask-1' &&
        paths.map((one) => one.split('/').at(-1)).join() === '1,2,1',
      picked,
      paths,
    );
  }

  // Enter ticks, and the next one opens; a second Enter of the same hand answers nothing, one picked before included
  move('/ask/2');
  await at('ask/2');
  key('1');
  await until(view, (job) => job.asks[ 1 ].answer?.pick === 0);
  move('/ask/1');
  await at('ask/1');
  await rest(500);
  js(() => {
    for (const _ of [ 1, 2 ])
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  });
  check(
    'a tick opens the next ask that waits',
    (await at('ask/2')) === 'ask/2',
  );
  await rest(600);
  let { asks } = await view();
  check(
    'a second Enter right after it answers nothing',
    asks[ 0 ].state === 'answered' && asks[ 1 ].state === 'open',
    asks.map(({ state }) => state),
  );
  now = await settled();
  check('and its element is in sight', isInSight(now), now);

  // his own zoom stays when the element is there to see
  const before = now;
  js(() => {
    document.querySelector('.react-transform-wrapper').dispatchEvent(
      new WheelEvent('wheel', {
        bubbles:    true,
        cancelable: true,
        clientX:    500,
        clientY:    400,
        deltaX:     9,
        deltaY:     7,
      }),
    );
  });
  key('j');
  await at('ask/3');
  await settled();
  key('k');
  await at('ask/2');
  now = await settled();
  check(
    '`j` and `k` keep a zoom he can read at',
    isInSight(now) && Math.abs(now.zoom - before.zoom) < 0.001,
    before,
    now,
  );

  // a click on a board gives it the keyboard; ours still work
  press(await boardSpot('admin-1728'));
  await rest(400);
  const holder = js(() => document.activeElement.tagName);
  const picked = (await view()).asks.map(({ answer }) => answer?.pick ?? null);

  for (const answers of [ '1', '2', 'Enter', 'r' ]) key(answers);
  await rest(400);
  ({ asks } = await view());
  check(
    'out of a board a digit, Enter and `r` answer nothing',
    holder === 'IFRAME' &&
      JSON.stringify(asks.map(({ answer }) => answer?.pick ?? null)) ===
        JSON.stringify(picked),
    holder,
    asks.map(({ answer }) => answer),
  );
  key('k');
  check('and `k` still steps', (await at('ask/1')) === 'ask/1', await path());
  key('j');
  await at('ask/2');
  const LIVE = '.loupe-board-live iframe';
  inBoard(LIVE, () => {
    const line = document.createElement('input');
    line.id = 'typed';
    document.body.append(line);
    line.focus();
  });
  key('j');
  key('1');
  await rest(400);
  const typed = inBoard(LIVE, () => document.querySelector('#typed').value);
  check(
    'a board where he types keeps its keys',
    (await path()) === 'ask/2' && typed === 'j1',
    await path(),
    typed,
  );
  inBoard(LIVE, () => {
    document.querySelector('#typed').remove();
  });
  key('c');
  check(
    '`c` on a live board starts a comment',
    await until(
      () => js(() => !!document.querySelector('.loupe-pointing')),
      (is) => is,
    ),
  );
  key('Escape');
};

const throughComments = async () => {
  // three comments of an agent, on three boards
  for (const [ board, words ] of [
    [ 'Main', 'Jessica' ],
    [ 'admin-1728', 'save' ],
    [ 'admin-900', 'save' ],
  ])
    spawnSync(
      'node',
      [
        'cli/vellum.ts',
        'comments',
        job,
        'open',
        '--as',
        'clio',
        board,
        words,
        'is this right?',
      ],
      { cwd: app },
    );
  // far out a name says what tells its board from the others
  await go('/comments');
  const names = js(() =>
    [ ...document.querySelectorAll('[data-title]') ]
      .map((title) => {
        const [ , head, tail ] = title.querySelector('[title]').children;
        const { left, right, top } = title.getBoundingClientRect();

        return {
          drawn: head.textContent + tail.textContent,
          isShown:
            getComputedStyle(title.querySelector('[title]')).visibility ===
            'visible',
          left,
          right,
          top,
          whole: title.querySelector('[title]').title,
        };
      })
      .filter(({ isShown }) => isShown),
  );
  const isApart = names.every((one) =>
    names.every(
      (other) =>
        other === one ||
        Math.abs(other.top - one.top) > 8 ||
        other.left >= one.right + 6 ||
        one.left >= other.right + 6,
    ),
  );
  check(
    'far out a board’s name says only what differs, and no two run together',
    names.some(({ drawn, whole }) => drawn === '900' && whole !== '900') &&
      isApart,
    names.slice(0, 8),
  );

  // a tab leads to what waits there, and leaves the view where nothing does
  const tab = (at) =>
    press(
      js((index) => {
        const { height, width, x, y } = document
          .querySelectorAll('aside nav a')
          [ index ].getBoundingClientRect();

        return [ x + width / 2, y + height / 2 ];
      }, at),
    );
  tab(0);
  const asked = await at('ask/1');
  tab(1);
  const told = await until(path, (one) => one.startsWith('comment/'));
  check(
    'a tab opens the first that waits for him there',
    asked === 'ask/1' && told === 'comment/3',
    asked,
    told,
  );

  await go('/comments');
  key('j');
  const first = await until(path, (one) => one.startsWith('comment/'));
  key('Enter');
  type('yes');
  key('Enter');
  const second = await until(path, (one) => one !== first);
  check(
    'an answer opens the next comment that waits for him',
    first === 'comment/3' && second === 'comment/2',
    first,
    second,
  );
  const now = await settled();
  check('and its element is in sight', isInSight(now), now);
  await pressButton('resolve');
  check(
    'a resolve opens the next one too',
    (await at('comment/1')) === 'comment/1',
    await path(),
  );
  await rest(800);
  const { comments } = await view();
  check(
    'and both words landed',
    comments[ 2 ]?.turn === 'agent' && comments[ 1 ]?.state === 'resolved',
    comments.map(({ state, turn }) => [ state, turn ]),
  );

  const copied = js(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('[data-title]'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    const words = getSelection().toString();
    getSelection().removeAllRanges();

    return [ words, document.querySelector('[data-title] [title]').title ];
  });
  check(
    'a name cut on screen is copied whole, once',
    copied[ 0 ] === copied[ 1 ] && copied[ 1 ].length > 16,
    copied,
  );

  await pressButton('resolve');
  await until(view, (job) => job.comments.every(({ turn }) => turn !== 'dima'));
  await rest(500);
  const viewAt = () =>
    js(
      () =>
        document.querySelector('.react-transform-component').style.transform,
    );
  tab(0);
  await at('ask/1');
  await settled();
  const closer = viewAt();
  tab(1);
  await at('comments');
  await settled();
  const stayed = viewAt();
  check(
    'a tab with nothing waiting leaves the view where it is',
    (await path()) === 'comments' && stayed === closer,
    await path(),
    closer,
    stayed,
  );

  // the overview is still there, inside the job
  js(() => document.querySelector('aside h1 a').click());
  await rest(500);
  check('the job’s title still leads to the overview', (await path()) === '');

  for (const [ width, height ] of [
    [ 1024, 700 ],
    [ 390, 844 ],
  ]) {
    ab('set', 'viewport', String(width), String(height));
    await go('/ask/2');
    const now = await seen();
    check(`a link shows its element at ${ width }`, isInSight(now), now);
  }
};

await (part === 'asks' ? throughAsks() : throughComments());
tally(`way ${ part }`);
