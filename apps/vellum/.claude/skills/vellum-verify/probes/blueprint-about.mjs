/**
 * More about a part, and the way back to the whole: `node blueprint-about.mjs <port>`. The sample map of nine: the card of a picked
 * part at 1440 and at 390, with the list folded and open, by mouse and by keys; «close all» beside the zoom. In its own temp
 * folder. Exit 1 on a miss.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';

const {
  port,
  ab,
  call,
  check,
  close,
  js,
  key,
  press,
  until,
  rest,
  serve,
  tally,
  url,
  vellum,
} = await openRoom({
  // far taller than the window
  designs: {
    own: { 'a.dc.html': [ 1440, 2160, '<!doctype html><body>a page</body>' ] },
  },
  repos: [ 'frame', 'bytes' ],
});
const look = () =>
  js(() => {
    const boxOf = (one) => {
      const { bottom, left, right, top } = one.getBoundingClientRect();

      return [ left, top, right, bottom ].map(Math.round);
    };
    const card = document.querySelector('[aria-label="about the picked part"]');
    const picked = document
      .querySelector('[data-selected]')
      ?.closest('[data-id]');
    const close = document.querySelector('[aria-label="close what is open"]');

    return {
      card:   card && { box: boxOf(card.closest('aside')), says: card.innerText },
      close:  close && { box: boxOf(close), isOff: close.disabled },
      parts:  document.querySelectorAll('.react-flow__node').length,
      path:   location.pathname,
      picked: picked && { box: boxOf(picked), id: picked.dataset.id },
      view:   document.querySelector('.react-flow__viewport')?.style.transform,
    };
  });
const settled = async () => {
  await rest(350);
  let before = '';

  for (let tries = 0; tries < 20; tries += 1) {
    const now = JSON.stringify(look());
    if (now === before) break;
    before = now;
    await rest(150);
  }

  return JSON.parse(before);
};
const open = async (path) => {
  ab('open', `${ url }${ path }`);
  ab('wait', '.react-flow__node');

  return settled();
};
const inkey = (name) => {
  key(name);

  return settled();
};
const middleOf = ([ left, top, right, bottom ]) => [
  (left + right) / 2,
  (top + bottom) / 2,
];
const pressOn = (id) => {
  press(
    middleOf(
      js((part) => {
        const { bottom, left, right, top } = document
          .querySelector(`.react-flow__node [data-id="${ part }"]`)
          .getBoundingClientRect();

        return [ left, top, right, bottom ];
      }, id),
    ),
  );

  return settled();
};
const isApart = ({ card, picked }) =>
  card.box[ 0 ] >= picked.box[ 2 ] ||
  card.box[ 2 ] <= picked.box[ 0 ] ||
  card.box[ 1 ] >= picked.box[ 3 ] ||
  card.box[ 3 ] <= picked.box[ 1 ];

try {
  await serve();
  const { out: said } = await vellum([
    'blueprint',
    'mods',
    'draw',
    'frame',
    'layout/samples/mods.parts',
  ]);
  const idOf = Object.fromEntries(
    [ ...said.matchAll(/^(?<id>[bcs]\d+)(?:~\w+)? (?<name>\S+)$/gmu) ].map(
      ({ groups }) => [ groups.name, groups.id ],
    ),
  );
  ab('set', 'viewport', '1440', '900');

  const whole = await open('/blueprint/mods');
  check(
    'the map shows nine tiles, no card, and nothing to close',
    whole.parts === 9 && !whole.card && whole.close?.isOff === true,
    whole,
  );
  const guard = await pressOn(idOf.guard);
  check(
    'a press on a part shows what it is about, beside it',
    guard.card?.says.includes('lose work') && isApart(guard),
    guard,
  );
  await pressOn(idOf.holds);
  ab('set', 'viewport', '1024', '900');
  await settled();
  const wide = await inkey('f');
  const right = js(() =>
    Math.max(
      ...[ ...document.querySelectorAll('.react-flow__node') ].map(
        (one) => one.getBoundingClientRect().right,
      ),
    ),
  );
  check(
    'with a card up the whole has all of the window, and the card stands beside its part',
    wide.picked?.id === idOf.holds &&
      right > 1024 - 320 &&
      right <= 1024 &&
      isApart(wide),
    right,
    wide,
  );
  ab('set', 'viewport', '1440', '900');
  const before = (await settled()).view;
  await inkey('c');
  const pointing = await settled();
  await inkey('Escape');
  const after = await settled();
  check(
    'the card is away while he points, comes back after, and the view stays',
    !pointing.card && after.card && after.view === before,
    pointing,
    after,
  );
  const next = await pressOn(idOf.stash);
  check(
    'a press on a level opens it with its card, and the level is not under it',
    next.parts === 14 &&
      next.card?.says.includes('What a thread wants') &&
      isApart(next) &&
      next.close?.isOff === false,
    next,
  );
  const inner = await inkey('Enter');
  const other = await inkey('ArrowRight');
  check(
    'by keys: Enter goes in, an arrow goes on, and the card tells of each',
    inner.card?.says !== next.card?.says &&
      other.card?.says !== inner.card?.says &&
      isApart(inner) &&
      isApart(other),
    inner,
    other,
  );
  const listed = await inkey('p');
  check(
    'with the list open the card stands over the list, and is the same',
    listed.card?.says === other.card?.says &&
      js(
        () =>
          document
            .querySelector('[aria-label="about the picked part"]')
            .closest('[data-about]') === null,
      ),
    listed,
  );
  await inkey('p');
  await inkey('Escape');
  const left = await inkey('Escape');
  check(
    'Esc goes out step by step, the level closes with the last, and with nothing picked there is no card',
    !left.card && !left.picked && left.parts === 9,
    left,
  );
  // with a part inside one picked, too
  await pressOn(idOf.herdr);
  await inkey('Enter');
  press(middleOf((await settled()).close.box));
  const back = await settled();
  check(
    'one press beside the zoom closes all of it and shows the whole',
    back.parts === 9 &&
      back.close.isOff &&
      !back.card &&
      back.view === whole.view,
    back,
    whole.view,
  );

  // from inside one, by the cross
  await pressOn(idOf.herdr);
  await inkey('Enter');
  const crossAt = () =>
    js(() => {
      const { bottom, left, right, top } = document
        .querySelector('[aria-label="let go of this part"]')
        .getBoundingClientRect();

      return [ left, top, right, bottom ];
    });
  js(() =>
    document.querySelector('[aria-label="let go of this part"]').focus(),
  );
  ab('press', 'Tab');
  check(
    'Tab goes from its cross right into the drawing',
    js(() => document.activeElement?.matches('[data-drawing]')),
    js(() => document.activeElement?.outerHTML.slice(0, 200)),
  );
  const steps = js(() => history.length);
  press(middleOf(crossAt()));
  const stepped = await settled();
  press(middleOf(stepped.close.box));
  await settled();
  const on = js(() => document.activeElement?.matches('[data-drawing]'));
  check(
    'its cross goes where Esc goes and leaves nothing for Back to open again, and the next key is for the drawing',
    stepped.picked?.id === idOf.herdr &&
      js(() => history.length) === steps &&
      on,
    stepped,
    steps,
    on,
  );
  await open('/blueprint/mods');
  await pressOn(idOf.guard);
  await inkey('f');
  const bare = await inkey('Escape');
  check(
    'the whole stands in the middle again once the card is gone',
    bare.view === whole.view && !bare.card,
    bare.view,
    whole.view,
  );
  // with a hand that shakes: the library takes that for a drag
  const [ x, y ] = middleOf(
    js((part) => {
      const { bottom, left, right, top } = document
        .querySelector(`.react-flow__node [data-id="${ part }"]`)
        .getBoundingClientRect();

      return [ left, top, right, bottom ];
    }, idOf.herdr),
  );
  ab('mouse', 'move', String(x), String(y));
  ab('mouse', 'down');
  ab('mouse', 'move', String(x + 3), String(y));
  ab('mouse', 'up');
  await settled();
  press(
    middleOf(
      js(() => {
        const { bottom, left, right, top } = document
          .querySelector('.react-flow__node [data-fold]')
          .getBoundingClientRect();

        return [ left, top, right, bottom ];
      }),
    ),
  );
  const shut = await settled();
  check(
    'the last level closed by its own key gives the whole back, with no card',
    shut.parts === 9 && !shut.card && shut.view === whole.view,
    shut,
    whole.view,
  );

  ab('screenshot', join(tmpdir(), `vellum-about-whole-${ port }.png`));
  await pressOn(idOf.herdr);
  await inkey('x');
  const again = await pressOn(idOf.herdr);
  check(
    'a level closed and opened again stands beside its card too',
    again.parts === 13 && isApart(again),
    again,
  );
  await inkey('Escape');

  // a word on every part and arrow, then each mark against each arrow's words
  const { parts } = await call('/mods');
  const spots = Object.keys(parts);
  await call('/mods/comments', {
    by:     'dima',
    writes: spots.map((part, index) => ({
      id:   `about-kit-${ index }`,
      kind: 'open',
      spot: { part },
      text: `on ${ part }`,
    })),
  });
  const covers = [];

  for (const [ path, zooms ] of [
    [ '/blueprint/mods', 0 ],
    [ `/blueprint/mods/${ idOf.stash }`, 0 ],
    [ `/blueprint/mods/${ idOf.dima }`, 2 ],
  ]) {
    await open(path);

    for (let turn = 0; turn < zooms; turn += 1) await inkey('+');
    covers.push(
      js(() => {
        // an open level hides what lies under it, so each is held against what lies as high
        const sheetOf = (one) => {
          let sheet = 0;

          for (
            let up = one;
            up && !up.matches('.react-flow');
            up = up.parentElement
          )
            sheet = Math.max(
              sheet,
              Math.floor((Number(getComputedStyle(up).zIndex) || 0) / 10_000),
            );

          return sheet;
        };
        const boxOf = (one, as = one) => {
          const { bottom, left, right, top } = as.getBoundingClientRect();

          return {
            bottom,
            left,
            right,
            says:  one.textContent,
            sheet: sheetOf(one),
            top,
          };
        };
        const boxesOf = (all) =>
          [ ...document.querySelectorAll(all) ].map((one) => boxOf(one));
        const marks = boxesOf('[data-bubble]');
        const words = boxesOf('.react-flow__edgelabel-renderer [data-id]');
        const parts = boxesOf('.react-flow__node [data-id^="b"]');

        const tiles = [
          ...document.querySelectorAll('.react-flow__node .part-closed'),
        ].map((one) => boxOf(one, one.closest('[data-id]')));

        return {
          // a level's own marks stand on its right top corner
          onTiles: marks.filter((mark) =>
            tiles.some(
              ({ bottom, left, right, sheet, top }) =>
                mark.sheet === sheet &&
                mark.left > left &&
                mark.right < right - 30 &&
                mark.top > top + 2 &&
                mark.bottom < bottom,
            ),
          ).length,
          lies: marks.flatMap((mark) =>
            words
              .filter(
                (one) =>
                  mark.sheet === one.sheet &&
                  mark.left < one.right - 1 &&
                  mark.right > one.left + 1 &&
                  mark.top < one.bottom - 1 &&
                  mark.bottom > one.top + 1,
              )
              .map((one) => `${ mark.says } on ${ one.says }`),
          ),
          marks:   marks.length,
          // a mark begins at the corner of its own part, so it covers no middle
          onParts: marks.filter((mark) =>
            parts.some(
              ({ bottom, left, right, sheet, top }) =>
                mark.sheet === sheet &&
                mark.left > left + 30 &&
                mark.right < right - 30 &&
                mark.top > top &&
                mark.bottom < bottom,
            ),
          ).length,
          words: words.length,
        };
      }),
    );
  }
  check(
    'no comment mark lies on the words of an arrow, on another part or on a closed level',
    covers.every(
      ({ lies, marks, onParts, onTiles, words }) =>
        lies.length === 0 &&
        onParts === 0 &&
        onTiles === 0 &&
        marks > 9 &&
        words > 3,
    ),
    covers,
  );

  // more on one part than have room over it
  await call('/mods/comments', {
    by:     'dima',
    writes: Array.from({ length: 12 }, (_, index) => ({
      id:   `about-crowd-${ index }`,
      kind: 'open',
      spot: { part: idOf.dima },
      text: `more ${ index }`,
    })),
  });
  await open('/blueprint/mods');
  const marksNow = () =>
    js(() => ({
      numbers: document.querySelectorAll('[data-bubble]').length,
      tiles:   [ ...document.querySelectorAll('.react-flow__node') ].filter((one) =>
        /, \d+ comments?/u.test(one.innerText),
      ).length,
    }));
  const marksOf = () =>
    js((part) => {
      const rectOf = (one) => {
        const { bottom, left, right, top } = one.getBoundingClientRect();

        return { bottom, left, right, top };
      };
      const own = rectOf(
        document.querySelector(`.react-flow__node [data-id="${ part }"]`),
      );
      const marks = [ ...document.querySelectorAll('[data-bubble]') ]
        .map(rectOf)
        .filter(
          (one) =>
            one.bottom > own.top - 200 &&
            one.bottom <= own.top + 2 &&
            one.left > own.left - 40 &&
            one.right < own.right + 40,
        );

      return marks.length;
    }, idOf.dima);
  // a level a link opened stays open, and an open one counts nothing
  js(() => document.querySelector('[aria-label="close what is open"]').click());
  await settled();
  const shown = marksNow();
  const over = marksOf();
  // the count on a closed level is a way in
  const firstSaid = () =>
    js(() => {
      const one = document.querySelector('[data-said]');
      const { height, width, x, y } = one.getBoundingClientRect();

      return {
        at:    [ x + width / 2, y + height / 2 ],
        level: one.closest('[data-id]').dataset.id,
        path:  one.pathname,
      };
    });
  const opened = async (path) => {
    await until(
      () => js(() => location.pathname),
      (at) => at === path,
    );
    await settled();

    return js(() => {
      const mark = document.querySelector('[data-bubble][aria-current]');
      const { bottom, right, x, y } = mark?.getBoundingClientRect() ?? {};

      return {
        at: location.pathname,
        isSeen:
          x >= 0 && y >= 0 && right <= innerWidth && bottom <= innerHeight,
        number: mark?.dataset.bubble,
      };
    });
  };
  const closeAll = async () => {
    await open('/blueprint/mods');
    js(() =>
      document.querySelector('[aria-label="close what is open"]').click(),
    );
    await settled();
  };
  const wayIn = firstSaid();
  const isIn = (id) =>
    id !== undefined && (id === wayIn.level || isIn(parts[ id ]?.in));
  const firstIn = Math.min(
    ...(await call('/mods')).comments
      .filter(
        ({ spot, state }) => state === 'open' && isIn(parts[ spot.part ].in),
      )
      .map(({ number }) => number),
  );
  press(wayIn.at);
  const byHand = await opened(wayIn.path);
  await closeAll();
  js(() => document.querySelector('[data-said]').focus());
  ab('press', 'Enter');
  const byKeys = await opened(wayIn.path);
  await closeAll();
  check(
    'a press on the count of a closed level, or `⏎` on it, opens the level at its first open comment',
    [ byHand, byKeys ].every(
      ({ at, isSeen, number }) =>
        at === wayIn.path && isSeen && number === String(firstIn),
    ),
    { byHand, byKeys, firstIn, wayIn },
  );
  await inkey('n');
  const none = marksNow();
  await open('/blueprint/mods');
  const reloaded = marksNow();
  check(
    'each comment has its number, many on one part over that part; `n` takes every trace of them away, the count on a closed level too, over a reload',
    shown.numbers > 20 &&
      shown.tiles > 0 &&
      over >= 12 &&
      [ none, reloaded ].every(
        ({ numbers, tiles }) => numbers === 0 && tiles === 0,
      ),
    shown,
    over,
    none,
    reloaded,
  );
  const { comments } = await call('/mods');
  const [ first ] = comments.filter(({ spot }) => spot?.part === idOf.dima);
  await open(`/blueprint/mods/comment/${ first.number }`);
  const own = js(() =>
    [ ...document.querySelectorAll('[data-bubble]') ].map(
      (one) => one.dataset.bubble,
    ),
  );
  await inkey('Escape');
  await inkey('c');
  await inkey('Escape');
  const anew = marksNow();
  check(
    'with them off the one he opened from the list has its number, and `c` turns all on',
    own.join() === String(first.number) && anew.numbers === shown.numbers,
    own,
    anew,
  );

  ab('set', 'viewport', '1440', '633');
  await open('/blueprint/mods');
  await inkey('?');
  const keys = js(() => {
    const list = document.querySelector('[data-keys]');

    return { has: list?.clientHeight, needs: list?.scrollHeight };
  });
  check(
    'in a low window every key is seen with no scroll',
    keys.needs > 0 && keys.needs <= keys.has,
    keys,
  );
  await inkey('Escape');

  ab('set', 'viewport', '390', '844');
  const phone = await open(`/blueprint/mods/${ idOf.redact }`);
  check(
    'at 390 the card stands below, inside the window, and the part over it',
    phone.card &&
      isApart(phone) &&
      phone.card.box[ 0 ] >= 0 &&
      phone.card.box[ 2 ] <= 390 &&
      phone.card.box[ 3 ] <= 844 &&
      phone.close.box[ 2 ] <= 390,
    phone,
  );
  ab('screenshot', join(tmpdir(), `vellum-about-390-${ port }.png`));
  const under = js(() =>
    [ ...document.querySelectorAll('main button:enabled, main a[href]') ]
      // one that is not drawn at this width covers nothing
      .filter(
        (one) =>
          !one.closest('.react-flow__viewport') &&
          one.getClientRects().length > 0,
      )
      .filter((one) => {
        const { height, width, x, y } = one.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);

        return !one.contains(top);
      })
      .map((one) => one.ariaLabel ?? one.innerText),
  );
  const touching = js(() => {
    const card = document.querySelector('[data-about]').getBoundingClientRect();

    return [ ...document.querySelectorAll('main button') ]
      .filter((one) => !one.closest('.react-flow__viewport, [data-about]'))
      .map((one) => ({ box: one.getBoundingClientRect(), one }))
      .filter(
        ({ box }) =>
          box.width > 0 &&
          box.left < card.right &&
          box.right > card.left &&
          box.top < card.bottom &&
          box.bottom > card.top,
      )
      .map(({ one }) => one.ariaLabel ?? one.innerText);
  });
  check(
    'at 390 the card and the buttons leave each other free, by their edges too',
    under.length === 0 && touching.length === 0,
    { touching, under },
  );
  // a lower phone, and each tile with as many words as the card holds
  ab('set', 'viewport', '390', '667');
  const tiles = Object.entries((await call('/mods')).parts).filter(
    ([ id, one ]) => !one.from && !one.in && id !== idOf.redact,
  );

  for (const [ id, { description }] of tiles)
    await call('/mods/edit', {
      by:   'clio',
      does: 'change',
      id:   `long-${ id }`,
      part: id,
      set:  { description: `${ description ?? 'more' } `.repeat(12) },
    });
  await open(`/blueprint/mods/${ tiles[ 0 ][ 0 ] }`);

  for (let step = 0; step < 3; step += 1) await inkey('+');
  const walked = [];

  for (const way of [ 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight' ])
    walked.push(await inkey(way));
  check(
    'on a lower phone the longest card leaves each part he walks to free',
    new Set(walked.map(({ picked }) => picked?.id)).size > 2 &&
      walked.every((one) => one.card && isApart(one)),
    walked.map(({ card, picked }) => ({ card: card?.box, picked })),
  );

  for (const [ id, { description }] of tiles)
    await call('/mods/edit', {
      by:   'clio',
      does: 'change',
      id:   `short-${ id }`,
      part: id,
      set:  { description: description ?? null },
    });
  ab('set', 'viewport', '390', '844');
  await inkey('Escape');
  await inkey('f');
  const outside = js(() =>
    [ ...document.querySelectorAll('.react-flow__viewport [data-id]') ]
      .filter((one) => {
        const { height, left, right } = one.getBoundingClientRect();

        return height > 0 && (left < 0 || right > innerWidth);
      })
      .map((one) => one.textContent),
  );
  check(
    'the whole map at 390 has each part and each word inside the window',
    outside.length === 0,
    outside,
  );
  const cut = js(() =>
    [ ...document.querySelectorAll('.react-flow__node span') ]
      .filter(
        (one) =>
          one.scrollHeight > one.clientHeight + 1 && one.clientHeight > 0,
      )
      .map((one) => one.textContent),
  );
  check('at 390 no word of the map is cut', cut.length === 0, cut);
  // a screen far taller than the window, with words about it
  const blueprint = async (...args) => {
    const { code, err, out } = await vellum(
      [ 'blueprint', ...args ],
      args.at(-1) === '-' ? 'box a: a\nbox b: b' : '',
    );
    if (code !== 0)
      throw new Error(`blueprint ${ args.join(' ') }: ${ err || out }`);
  };
  await blueprint('tall', 'draw', 'frame', '-');
  await blueprint(
    'tall',
    'add',
    'screen',
    '--screen',
    'own/a.dc.html',
    'a page',
  );
  const about = 'what this page shows him, and where each answer goes';
  await blueprint('tall', 'change', 'd1', '--about', about);
  ab('set', 'viewport', '375', '667');
  const tall = await open('/blueprint/tall/d1');
  await rest(500);
  const hidden = js(() =>
    [ ...document.querySelectorAll('main button, main a[href]') ]
      .filter((one) => /wake it|open in the lens/u.test(one.innerText))
      .map((one) => {
        const { height, width, x, y } = one.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);

        return one.contains(top);
      }),
  );
  check(
    'in a small window the card leaves the keys of a tall screen free',
    tall.card && String(hidden) === 'true,true',
    tall,
    hidden,
  );
  ab('screenshot', join(tmpdir(), `vellum-about-tall-${ port }.png`));

  ab('set', 'viewport', '1440', '900');
  await open(`/blueprint/mods/${ idOf.stash }`);
  ab('screenshot', join(tmpdir(), `vellum-about-${ port }.png`));
  ab('set', 'media', 'dark');
  await settled();
  ab('screenshot', join(tmpdir(), `vellum-about-dark-${ port }.png`));
  console.log(`   ${ join(tmpdir(), `vellum-about*-${ port }.png`) }`);
} finally {
  await close();
}
tally('blueprint about');
