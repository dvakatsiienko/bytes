/**
 * The arrow tool: `node blueprint-arrow.mjs <port> drawn|none|lost|page|stray`. `drawn`: from part to part by a drag, by two presses and by
 * keys, read by the cli, and still on both after a move. `none`: what makes no arrow, and why. `lost`: a reload, a deleted end, a dead
 * server. `stray`: a drag that begins or ends over empty room, joined later. `page`: a page he drew as a box, with a list and a form over it. In its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';

import { app } from './drive.mjs';
import { middle, openHandRoom } from './hand-room.mjs';

const room = await openHandRoom({
  draw:  (part) => (part === 'page' ? null : undefined),
  parts: [ 'drawn', 'none', 'lost', 'page', 'stray' ],
});
const { tap, part, check, edit, env, filed, hand, hisEdits, id, open, rest } =
  room;
const { kill, serve, settled } = room;
const COMMAND = 4;
const seen = () =>
  hand.js(() => ({
    isDrawn: document.querySelector('[data-drawn-arrow]') !== null,
    line:    document.querySelector('[data-typed] textarea')?.value ?? null,
    rings:   [ ...document.querySelectorAll('[data-arrow-end]') ].map(
      (one) => one.dataset.arrowEnd,
    ),
    says: [ ...document.querySelectorAll('.drawing > output') ]
      .map((one) => one.innerText)
      .join(),
    tool: document.querySelector('.drawing').dataset.tool ?? null,
  }));
const [ you, ok, note, shop, list, cart, store ] = [
  'where you are now',
  'it goes well',
  'some words to be selected',
  'the shop',
  'the list',
  'the cart',
  'the store',
].map(id);
const screen = Object.keys(room.made).find((one) => one.startsWith('d'));
const drag = async (from, to) => {
  await hand.down(from);
  await hand.go(to);
  const mid = await seen();
  await hand.up();
  await hand.frame();

  return mid;
};
const say = async (words) => {
  if (words) await hand.type(words);
  await tap('Escape');
};
/** its number is the server's to tell, and that may come after all else is still */
const picked = async () => {
  for (let tries = 0; tries < 20; tries += 1) {
    if ((await room.look()).path.startsWith('/a')) break;
    await rest(100);
  }

  return settled();
};
const arrows = (parts) =>
  Object.fromEntries(Object.entries(parts).filter(([ , one ]) => one.from));
const newIn = (was, is) => Object.keys(is).filter((one) => !(one in was));

const drawn = async () => {
  const start = (await open()).parts;
  const at = (one) => middle(start[ one ]);

  /** one arrow, by whatever `make` does, and all that is to be true of it */
  const makes = async (name, [ from, to ], words, make, places = {}) => {
    const was = await filed();
    const [ count, { view }] = [ hisEdits(), await settled() ];
    await tap('a');
    const mid = await make();
    const typing = await seen();
    // the tool is put down first
    await tap('Escape');
    let after = await picked();
    if (words) {
      await tap('Enter');
      await say(words);
      after = await settled();
    }
    const is = await filed();
    const [ made, ...more ] = newIn(was, is);
    check(
      `${ name }: one arrow, one edit and one for its words, both parts ringed, no line open and the tool still on, picked`,
      more.length === 0 &&
        made?.startsWith('a') &&
        JSON.stringify(is[ made ]) ===
          JSON.stringify({
            from,
            ...(words && { text: words }),
            to,
            ...places,
          }) &&
        mid.rings.join() === `${ from },${ to }` &&
        mid.isDrawn &&
        typing.line === null &&
        typing.tool === 'arrow' &&
        after.loose === 0 &&
        after.path === `/${ made }` &&
        hisEdits() === count + (words ? 2 : 1),
      { after, is: is[ made ], made, mid, more, typing },
    );

    return { after, made, view };
  };

  const first = await makes(
    'a drag from box to circle',
    [ ok, you ],
    'back',
    () => drag(at(ok), at(you)),
  );
  check('and the view stands still', first.after.view === first.view, first);
  await makes(
    'a drag onto a closed level ends on the level',
    [ list, store ],
    'to it',
    () => drag(at(list), at(store)),
  );
  await makes('a drag onto a screen', [ note, screen ], '', () =>
    drag(at(note), at(screen)),
  );
  const [ left, top, , high ] = start[ shop ];
  await makes(
    'a drag into the room of a section ends on the section',
    [ you, shop ],
    'in',
    () => drag(at(you), [ left + 16, top + high - 16 ]),
  );
  await makes(
    'a drag that let go 5 px beside the part',
    [ note, you ],
    'near',
    () => {
      const [ x, y, w, h ] = start[ you ];

      return drag(at(note), [ x + w / 2, y + h + 5 ]);
    },
    { toAt: 'bottom 50' },
  );
  await makes('a press on each', [ cart, ok ], 'by presses', async () => {
    await hand.down(at(cart));
    await hand.up();
    await hand.frame();
    const one = await seen();
    check(
      'the first press alone puts a ring on it',
      one.rings.join() === cart && one.tool === 'arrow',
      one,
    );
    await hand.down(at(ok));
    const two = await seen();
    await hand.up();
    await hand.frame();

    return { ...two, isDrawn: true, rings: [ cart, ok ] };
  });

  // by keys: he has the box, walks to the circle beside it
  await open(`/${ you }`);
  const was = await filed();
  await tap('a');
  const begun = await seen();
  let there;

  for (const key of [ 'ArrowRight', 'ArrowDown', 'ArrowRight' ]) {
    await tap(key);
    there = await seen();
    if (there.rings.length === 2) break;
  }
  await tap('Enter');
  const typing = await seen();
  const after = await settled();
  const is = await filed();
  const [ made, ...more ] = newIn(was, is);
  check(
    'by keys: `a` on the picked part, an arrow key to another, Enter',
    begun.rings.join() === you &&
      there.rings.length === 2 &&
      there.isDrawn &&
      typing.line === null &&
      typing.tool === 'arrow' &&
      more.length === 0 &&
      is[ made ].from === you &&
      is[ made ].to === there.rings[ 1 ] &&
      // he goes on from the part he came to
      after.path === `/${ there.rings[ 1 ] }`,
    { after, begun, is: is[ made ], more, there, typing },
  );
  await tap('Escape');
  await tap('Escape');
  const nowhere = await settled();
  await tap('a');
  await tap('ArrowRight');
  await tap('Enter');
  const second = await seen();
  await tap('Escape');
  check(
    'by keys with nothing picked: Enter on the first part begins it',
    nowhere.path === '' && second.rings.length === 1 && second.line === null,
    { nowhere, second },
  );

  const told = execFileSync(
    process.execPath,
    [ 'cli/vellum.ts', 'blueprint', 'map' ],
    {
      cwd:      app,
      encoding: 'utf8',
      env,
    },
  );
  check(
    'an agent reads the words, both parts and the arrow between them',
    [ 'where you are now', 'it goes well', 'back' ].every((one) =>
      told.includes(one),
    ) && new RegExp(`${ ok }[^\n]*→[^\n]*${ you }[^\n]*back`, 'u').test(told),
    told,
  );
  await hand.down(middle((await settled()).parts[ ok ]));
  await hand.go([ at(ok)[ 0 ] + 60, at(ok)[ 1 ] + 160 ]);
  await hand.up();
  const moved = await settled();
  check(
    'every arrow still ends on its two parts after a move',
    moved.loose === 0,
    moved,
  );

  const many = Object.keys(arrows(await filed())).length;
  await tap('z', COMMAND);
  await settled();
  await tap('z', COMMAND);
  await settled();
  const now = await filed();
  check(
    'one ⌘Z for the move, and one takes an arrow back whole',
    Object.keys(arrows(now)).length === many - 1 && !(made in now),
    now,
  );
};

const none = async () => {
  const { parts, view } = await open();
  const [ was, count ] = [ await filed(), hisEdits() ];
  const at = (one) => middle(parts[ one ]);
  const free = [ 1200, 700 ];
  const isNone = async (name, why, more = {}) => {
    const now = await seen();
    await rest(100);
    check(
      name,
      newIn(was, await filed()).length === 0 &&
        hisEdits() === count &&
        now.line === null &&
        !now.isDrawn &&
        now.says.includes(why) &&
        now.tool === 'arrow' &&
        !more.miss,
      { ...more, now },
    );
  };
  await tap('a');
  const [ x, y, w, h ] = parts[ you ];
  await drag([ x + 10, y + h / 2 ], [ x + w - 10, y + h / 2 ]);
  await isNone('let go over its own part', 'that is its own part');
  await hand.down(free);
  await hand.up();
  await hand.frame();
  await isNone('a press alone on the desk', 'drag to draw one');
  await hand.down(free);
  await hand.go(at(you));
  await tap('Escape');
  await hand.up();
  await isNone('Esc drops one begun on the desk too', '');
  await hand.down(at(you));
  await hand.go(at(ok));
  await tap('Escape');
  const dropped = await seen();
  await hand.go(free);
  await hand.up();
  await isNone('Esc in the middle of it drops it, and the tool stays', '', {
    dropped,
    miss: dropped.isDrawn || dropped.rings.length > 0,
  });
  await hand.down(at(you));
  await hand.go(at(ok));
  await hand.js(() => window.dispatchEvent(new Event('blur')));
  await hand.up();
  await isNone('a window that loses the focus drops it', '');
  await hand.down(at(you));
  await hand.go(at(ok));
  await edit({ does: 'delete', part: you });
  await rest(300);
  await hand.up();
  await hand.frame();
  await rest(100);
  const now = await seen();
  check(
    'the part it comes from is deleted under his mouse: no arrow, and why',
    newIn(was, await filed()).length === 0 &&
      now.line === null &&
      now.says.includes('began on is gone'),
    now,
  );
  await tap('Escape');
  const after = await settled();
  check(
    'Esc puts the tool down, the view never moved',
    (await seen()).tool === null && after.view === view,
    after,
  );
};

const lost = async () => {
  await open();
  const was = await filed();
  // a line on a new arrow opens by itself no more; one half typed on an older page is still his
  const typedBefore = async (from, to, words) => {
    await tap('t');
    await hand.down([ 1200, 720 ]);
    await hand.up();
    await hand.type(words);
    await rest(200);
    await room.asOldDraft({ from, is: 'arrow', to });
    await open();
  };
  await typedBefore(you, cart, 'half a');
  const back = await seen();
  check(
    'a reload brings the line back, with its words and its arrow',
    back.line === 'half a' && back.isDrawn,
    back,
  );
  await hand.type(' word');
  await tap('Escape');
  await settled();
  const is = await filed();
  const [ made ] = newIn(was, is);
  check(
    'and it is one arrow in the file',
    is[ made ]?.text === 'half a word' &&
      is[ made ].from === you &&
      is[ made ].to === cart,
    is[ made ],
  );

  await tap('Escape');
  await typedBefore(ok, cart, 'kept');
  await edit({ does: 'delete', part: ok });
  await rest(400);
  await tap('Escape');
  const asks = await hand.js(
    () => document.querySelector('[data-typed] [role=alert]')?.innerText ?? '',
  );
  await hand.js(() =>
    [ ...document.querySelectorAll('[data-typed] button') ]
      .find((one) => one.innerText.includes('new one'))
      ?.click(),
  );
  await settled();
  const after = await filed();
  const text = newIn(is, after).map((one) => after[ one ]);
  check(
    'a part it joins is deleted while he types: he is asked, and his words go into a text',
    asks.includes('a part it joins was deleted') &&
      text.length === 1 &&
      text[ 0 ].text === 'kept' &&
      !text[ 0 ].from,
    { asks, text },
  );

  await kill();
  const now = (await room.look()).parts;
  await tap('a');
  await drag(middle(now[ you ]), middle(now[ store ]));
  await rest(300);
  const alone = await room.look();
  await serve();
  await settled();
  let there;

  for (let tries = 0; tries < 60; tries += 1) {
    there = Object.values(await filed()).filter(
      (one) => one.from === you && one.to === store,
    );
    if (there.length > 0) break;
    await rest(200);
  }
  check(
    'the server is away: it stands there, and lands once',
    alone.unsent === 1 && there.length === 1,
    { alone, there },
  );

  {
    // the part he began on goes elsewhere under his pen
    await tap('Escape');
    await tap('a');
    const before = await filed();
    const { parts: now } = await settled();
    await hand.down(middle(now[ you ]));
    await hand.go(middle(now[ cart ]));
    const went = await edit({ at: [ -400, 700 ], does: 'move', part: you });
    await rest(400);
    const { parts: then } = await room.look();
    await hand.go(middle(then[ cart ]));
    await hand.up();
    await settled();
    const drawn = await filed();
    const [ one ] = newIn(before, drawn);
    check(
      'an agent moves the part he began the arrow on: it begins there all the same',
      went.is === 'saved' && drawn[ one ]?.from === you && drawn[ one ].to === cart,
      { arrow: drawn[ one ], went },
    );
  }
};

const page = async () => {
  await open();
  const boxed = async (words, [ x, y ], to) => {
    await tap('r');
    await drag([ x, y ], to);
    await room.sayOnNew(words);
  };
  // the list first, the page round it, then the form in it
  await boxed('list', [ 400, 260 ], [ 600, 600 ]);
  await boxed('page', [ 340, 180 ], [ 1100, 660 ]);
  await boxed('form', [ 720, 260 ], [ 1040, 600 ]);
  await tap('a');
  await drag([ 500, 430 ], [ 880, 430 ]);
  await room.sayOnNew('opens');
  await tap('Escape');
  await settled();
  const is = await filed();
  const of = (words) => Object.keys(is).find((one) => is[ one ].text === words);
  const seenAt = await hand.js(
    ([ list, sheet, form, arrow ]) => {
      const node = (one) =>
        document.querySelector(`.react-flow__node[data-id="${ one }"]`);
      const top = ([ x, y ]) =>
        document.elementFromPoint(x, y)?.closest('[data-id]')?.dataset.id;
      const mid = (box) => [ box.x + box.width / 2, box.y + box.height / 2 ];
      const words = node(sheet)
        .querySelector('[data-words]')
        .getBoundingClientRect();
      const path = document
        .querySelector(`.react-flow__edge[data-id="${ arrow }"] path`)
        .getBoundingClientRect();

      return {
        arrow: top([ path.x + path.width / 2, path.y + path.height / 2 ]),
        form:  top(mid(node(form).getBoundingClientRect())),
        list:  top(mid(node(list).getBoundingClientRect())),
        words: top([ words.x + 5, words.y + words.height / 2 ]),
      };
    },
    [ of('list'), of('page'), of('form'), of('opens') ],
  );
  check(
    'on a page he drew as a box: the list, the form, the arrow and the page’s own word are all to be seen',
    seenAt.arrow === of('opens') &&
      seenAt.form === of('form') &&
      seenAt.list === of('list') &&
      seenAt.words === of('page'),
    seenAt,
  );
  await hand.down([ 350, 640 ]);
  await hand.up();
  await tap('Enter');
  const typing = await hand.js(() => {
    const { height } = document
      .querySelector('[data-typed]')
      .getBoundingClientRect();

    return height;
  });
  await say(' one');
  await settled();
  check(
    'its words are typed over its top alone, and what stands on it stays in sight',
    typing < 60 && (await filed())[ of('page') ].text === 'page one',
    { typing },
  );
  const faults = execFileSync(
    process.execPath,
    [ 'cli/vellum.ts', 'blueprint', 'map', 'check' ],
    { cwd: app, encoding: 'utf8', env },
  );
  check(
    'and the check finds nothing wrong in it',
    !/ lie| lies| behind/u.test(faults),
    faults,
  );
};

const stray = async () => {
  const pressTip = async ({ at }) => {
    await hand.down(at);
    await hand.up();
  };
  const { parts } = await open();
  const at = (one) => middle(parts[ one ]);
  const pathOf = (one) =>
    hand.js(
      (id) =>
        document
          .querySelector(`.react-flow__edge[data-id="${ id }"] path`)
          ?.getAttribute('d') ?? null,
      one,
    );
  const LOOSE = /^-?\d+,-?\d+(?: in s\d+)?$/u;
  const tool = async (key, from, to) => {
    const was = await filed();
    const count = hisEdits();
    await tap(key);
    const mid = await drag(from, to);
    await tap('Escape');
    const after = await picked();
    const is = await filed();
    const [ made, ...more ] = newIn(was, is);

    return {
      after,
      arrow: is[ made ],
      isOne: more.length === 0 && hisEdits() === count + 1,
      made,
      mid,
    };
  };
  const [ left, top, , high ] = parts[ shop ];
  const cases = [
    [
      'from a part to empty room',
      'a',
      at(you),
      [ 1200, 700 ],
      (one) => one.from === you && LOOSE.test(one.to),
    ],
    [
      'from empty room to a part',
      'a',
      [ 1200, 640 ],
      at(ok),
      (one) => LOOSE.test(one.from) && one.to === ok,
    ],
    [
      'over empty room alone, a line',
      'l',
      [ 1100, 760 ],
      [ 1240, 780 ],
      (one) =>
        LOOSE.test(one.from) && LOOSE.test(one.to) && one.line === 'plain',
    ],
    [
      'from a part to the room of its own section',
      'a',
      at(list),
      [ left + 20, top + high - 12 ],
      (one) => one.from === list && one.to.endsWith(` in ${ shop }`),
    ],
  ];
  const all = [];

  for (const [ name, key, from, to, isRight ] of cases) {
    const one = await tool(key, from, to);
    all.push(one);
    check(
      `${ name }: it stays, one edit, drawn on the way and after, picked, and nothing is said`,
      one.isOne &&
        one.arrow &&
        isRight(one.arrow) &&
        one.mid.isDrawn &&
        one.mid.says === '' &&
        one.after.path === `/${ one.made }` &&
        (await pathOf(one.made)) !== null,
      { ...one, path: await pathOf(one.made) },
    );
  }
  const shaken = hisEdits();
  await tap('a');
  await hand.go([ 1300, 600 ], 1);
  await hand.down([ 1300, 600 ]);
  await hand.go([ 1360, 600 ], 4);
  await hand.go([ 1302, 601 ], 4);
  await hand.up();
  await tap('Escape');
  await rest(300);
  check(
    'a drag over empty room that comes back to where it began leaves nothing',
    hisEdits() === shaken,
    { hisEdits: hisEdits(), shaken },
  );
  const [ first ] = all;
  const paths = async () => {
    const found = [];

    for (const { made } of all) found.push(await pathOf(made));

    return JSON.stringify(found);
  };
  await tap('Escape');
  await settled();
  const drawnNow = await paths();
  await open();
  check(
    'a page opened anew draws each just as it was',
    (await paths()) === drawnNow && !drawnNow.includes('null'),
    { drawnNow, now: await paths() },
  );
  const cli = () =>
    execFileSync(process.execPath, [ 'cli/vellum.ts', 'blueprint', 'map' ], {
      cwd:      app,
      encoding: 'utf8',
      env,
    });
  check(
    'an agent’s list says that it goes nowhere yet',
    new RegExp(`${ first.made }[^\n]*goes nowhere yet`, 'u').test(cli()),
    cli(),
  );

  // its part goes elsewhere, the end stays
  const lastOf = async (one) => (await pathOf(one))?.split(/[A-Z]/u).at(-1);
  const end = await lastOf(first.made);
  await hand.down(middle((await settled()).parts[ you ]));
  await hand.go([ at(you)[ 0 ] - 60, at(you)[ 1 ] + 90 ]);
  const held = await lastOf(first.made);
  await hand.up();
  await settled();
  check(
    'its part is dragged: the end stays where he put it, under his hand and after',
    held === end &&
      (await lastOf(first.made)) === end &&
      (await filed())[ first.made ].to === first.arrow.to,
    { end, held, now: await lastOf(first.made) },
  );

  // with another part picked, by `v` and with the arrow's own tool still on
  const tipAt = (one) =>
    hand.js((id) => {
      const tip = document.querySelector(`[data-tip="${ id }"]`);
      if (!tip) return null;
      const { height, width, x, y } = tip.getBoundingClientRect();
      const at = [ x + width / 2, y + height / 2 ];

      return {
        at,
        isOnTop: document.elementFromPoint(...at) === tip,
        cursor:  getComputedStyle(tip).cursor,
        shows:   getComputedStyle(tip, '::after').display !== 'none',
      };
    }, one);

  for (const key of [ 'v', 'a' ]) {
    await open(`/${ ok }`);
    await tap(key);
    await hand.go([ 700, 860 ], 1);
    const before = await tipAt(first.made);
    const [ was, count ] = [ await filed(), hisEdits() ];
    await hand.go(before.at, 1);
    const over = await tipAt(first.made);
    await hand.down(before.at);
    await hand.go([ before.at[ 0 ] - 70, before.at[ 1 ] - 30 ]);
    await hand.up();
    const after = await picked();
    const is = await filed();
    check(
      `a loose end goes along at once with another part picked, with \`${ key }\`: one edit, no second arrow, picked after`,
      before.isOnTop &&
        !before.shows &&
        over.shows &&
        over.cursor === 'grab' &&
        newIn(was, is).length === 0 &&
        hisEdits() === count + 1 &&
        is[ first.made ].to !== was[ first.made ].to &&
        LOOSE.test(is[ first.made ].to) &&
        after.path === `/${ first.made }`,
      { after: after.path, before, is: is[ first.made ], over },
    );
    await tap('Escape');
    await tap('z', COMMAND);
    await settled();
  }
  await open(`/${ ok }`);
  await pressTip(await tipAt(first.made));
  check(
    'a press alone on it picks its arrow',
    (await picked()).path === `/${ first.made }`,
    await settled(),
  );
  // a part he puts over it is what he takes there
  const { at: spot } = await tipAt(all[ 1 ].made);
  const covered = (await settled()).parts[ note ];
  await hand.down(middle(covered));
  await hand.go(spot);
  await hand.up();
  await settled();
  const tipUnder = await tipAt(all[ 1 ].made);
  check(
    'under a part it is out of the way: a press there is on the part',
    tipUnder !== null && !tipUnder.isOnTop,
    { covered, spot, tipUnder },
  );
  await tap('z', COMMAND);
  await settled();

  // by its grip: elsewhere, then onto a part
  await open(`/${ first.made }`);
  const gripAt = () =>
    hand.js(() => {
      const { height, width, x, y } = document
        .querySelector('[data-end="to"]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });
  const [ x, y ] = await gripAt();
  await hand.down([ x, y ]);
  await hand.go([ x - 80, y - 20 ]);
  await hand.up();
  await settled();
  const moved = (await filed())[ first.made ];
  const goal = middle((await settled()).parts[ cart ]);
  await hand.down(await gripAt());
  await hand.go(goal);
  await hand.up();
  await settled();
  const joined = (await filed())[ first.made ];
  check(
    'its loose end goes where he drags it, and joins the part he drops it on',
    LOOSE.test(moved.to) && moved.to !== first.arrow.to && joined.to === cart,
    { joined, moved },
  );
  await tap('z', COMMAND);
  await settled();
  const once = (await filed())[ first.made ];
  await tap('z', COMMAND);
  await settled();
  const twice = (await filed())[ first.made ];
  check(
    'one ⌘Z takes back each step',
    once.to === moved.to && twice.to === first.arrow.to,
    { once, twice },
  );

  // by keys: onto the end, then to the next part that way
  await tap('Tab');
  await tap('Tab');
  const said = await hand.js(
    () => document.querySelector('.drawing [aria-live]').innerText,
  );
  await tap('ArrowLeft');
  await tap('Enter');
  await settled();
  const byKeys = (await filed())[ first.made ];
  check(
    'by keys: the end says that it goes nowhere yet, and an arrow key and Enter join it',
    said.includes('goes nowhere yet') && !LOOSE.test(byKeys.to),
    { byKeys, said },
  );

  // in an open level: a link to a part in it opens it
  const inside = Object.keys(await filed()).find(
    (one) => room.made[ one ]?.in === store,
  );
  await open(`/${ inside }`);
  const { parts: seenOpen } = await settled();
  const [ x0, y0, w0, h0 ] = seenOpen[ store ];
  const deep = await tool('a', middle(seenOpen[ inside ]), [
    x0 + w0 - 14,
    y0 + h0 - 14,
  ]);
  const isOpenDrawn = (await pathOf(deep.made)) !== null;
  await hand.js(() =>
    document.querySelector('[aria-label="close all that is open"]').click(),
  );
  const closed = await settled();
  const isClosedDrawn = (await pathOf(deep.made)) !== null;
  check(
    'in an open level it belongs to that level, and is away with it',
    deep.arrow?.from === inside &&
      deep.arrow.to.endsWith(` in ${ store }`) &&
      isOpenDrawn &&
      !isClosedDrawn,
    { closed: closed.parts, deep, isClosedDrawn, isOpenDrawn },
  );

  await open();
  const alone = await tool('a', [ 1120, 640 ], [ 1240, 700 ]);
  await tap('Escape');
  await tap('s');
  await drag([ 1080, 600 ], [ 1300, 760 ]);
  await room.sayOnNew('round it');
  await settled();
  const taken = (await filed())[ alone.made ];
  check(
    'a section he draws round one with nothing else in it takes both its ends in',
    alone.arrow !== undefined &&
      [ taken.from, taken.to ].every((end) => / in s\d+$/u.test(end)),
    { alone, taken },
  );

  await open(`/${ list }`);
  await tap('Backspace');
  await settled();
  check(
    'a part that is deleted takes along an arrow whose other end goes nowhere',
    !(all[ 3 ].made in (await filed())),
    await filed(),
  );
};

try {
  await { drawn, lost, none, page, stray }[ part ]();
} finally {
  await room.close();
}
room.tally(`blueprint-arrow ${ part }`);
