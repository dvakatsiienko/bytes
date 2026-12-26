/**
 * The arrow tool: `node canvas-arrow.mjs <port> drawn|none|lost|page [folder for pictures]`. `drawn`: from part to part by a drag, by two presses and by
 * keys, read by the cli, and still on both after a move. `none`: what makes no arrow, and why. `lost`: a reload, a deleted end, a dead
 * server. `page`: a page he drew as a box, with a list and a form over it. In its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';

import { app } from './drive.mjs';
import { middle, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const [ , , , part, shots ] = process.argv;
if (!port || ![ 'drawn', 'lost', 'none', 'page' ].includes(part)) {
  console.error('canvas-arrow: <port> drawn|none|lost|page');
  process.exit(2);
}
const room = await openHandRoom(
  port,
  `arrow-${ part }`,
  part === 'page' ? null : undefined,
);
const { ab, check, edit, env, filed, hand, hisEdits, id, open, rest } = room;
const { kill, serve, settled } = room;
const COMMAND = 4;
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const shoot = (name) => shots && ab('screenshot', `${ shots }/arrow-${ name }.png`);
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
const board = Object.keys(room.made).find((one) => one.startsWith('d'));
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
  shoot('typed');
  await makes(
    'a drag onto a closed level ends on the level',
    [ list, store ],
    'to it',
    () => drag(at(list), at(store)),
  );
  await makes('a drag onto a board', [ note, board ], '', () =>
    drag(at(note), at(board)),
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
    [ 'cli/vellum.ts', 'canvas', 'map' ],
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
  const mid = await drag(at(you), free);
  await isNone('let go over the desk', 'there is no part where you let go', {
    mid,
    miss: mid.rings.join() !== you || !mid.isDrawn,
  });
  const [ x, y, w, h ] = parts[ you ];
  await drag([ x + 10, y + h / 2 ], [ x + w - 10, y + h / 2 ]);
  await isNone('let go over its own part', 'from one part to another');
  await drag(free, at(you));
  await isNone('begun on the desk', 'begins on a part');
  const [ left, top, , high ] = parts[ shop ];
  await drag(at(list), [ left + 20, top + high - 12 ]);
  await isNone(
    'from a part to the room of its own section',
    'there is no part where you let go',
  );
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
      now.says.includes('begins on a part'),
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
  shoot('page');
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
    [ 'cli/vellum.ts', 'canvas', 'map', 'check' ],
    { cwd: app, encoding: 'utf8', env },
  );
  check(
    'and the check finds nothing wrong in it',
    !/ lie| lies| behind/u.test(faults),
    faults,
  );
};

try {
  await { drawn, lost, none, page }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-arrow ${ part }`);
