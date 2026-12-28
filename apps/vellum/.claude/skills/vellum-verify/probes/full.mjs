// full.mjs room|old <port> <job> <pid> <session> — a browser with no room left, and words that an older build left in the other
// store it had: one `✅` or `🐞` line a check. A tab's `sessionStorage.disk`, `silent`, makes its IndexedDB answer nothing.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('full: room|old <port> <job> <pid> <session>');
  process.exit(2);
}
const script = join(dirname(job), 'disk.js');
writeFileSync(
  script,
  `(() => {
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...given) {
    return sessionStorage.getItem('disk') ? new EventTarget() : open.apply(this, given);
  };
})()`,
);
// the browser reads it, no build does
// oxlint-disable-next-line turbo/no-undeclared-env-vars
process.env.AGENT_BROWSER_INIT_SCRIPTS = script;

const { ab, check, js, key, page, panel, rest, tally, type, until, view } =
  drive(port, job, session);

const box = () =>
  js(() => document.querySelector('aside [data-open] textarea')?.value ?? null);
const focus = () =>
  js(() => {
    const line = document.querySelector('aside [data-open] textarea');
    line.focus();
    line.setSelectionRange(line.value.length, line.value.length);
  });
const beside = () =>
  js(
    () =>
      document.querySelector('aside [data-open] [data-beside]')?.innerText ??
      '',
  );
const boxIs = (words) => until(box, (value) => value === words);
const say = async (words) => {
  focus();
  type(words);
  await rest(500);
};
const isThere = () => until(box, (value) => value !== null);
const open = async (id) => {
  ab('open', `${ page }/ask/${ id }`);
  await isThere();
  await rest(500);
};
const reload = async () => {
  ab('reload');
  await isThere();
};
/** all but so many letters */
const fill = (left = 0) =>
  js((but) => {
    let size = 1 << 20;
    let count = Object.keys(localStorage).length;

    while (size > 0) {
      try {
        localStorage.setItem(`fill${ count }`, 'x'.repeat(size));
        count += 1;
      } catch {
        size >>= 1;
      }
    }

    const [ first ] = Object.keys(localStorage).filter((name) =>
      name.startsWith('fill'),
    );
    localStorage.setItem(first, localStorage.getItem(first).slice(but));
  }, left);
const free = () =>
  js(() => {
    for (const name of Object.keys(localStorage))
      if (name.startsWith('fill')) localStorage.removeItem(name);
  });
/** what the other store holds, whole */
const held = async () => {
  js(() => {
    delete window.held;
    const asked = indexedDB.open('unsaved-words', 1);
    asked.addEventListener('success', () => {
      const all = asked.result
        .transaction('words')
        .objectStore('words')
        .getAll();
      all.addEventListener('success', () => {
        asked.result.close();
        window.held = all.result;
      });
    });
  });

  return JSON.stringify(
    await until(() => js(() => window.held ?? null), Boolean),
  );
};
/** what the browser's two stores hold of the first ask from now on, as a page with no eye on them left it */
const plant = async (inLocal, onDisk) => {
  js(
    (local, far) => {
      const name = `speak/ask-1/${ document.querySelector('[data-ask="ask-1"] [data-question]').textContent }`;
      const made = (words) =>
        words && {
          ask:      'ask-1',
          job:      'speak',
          key:      crypto.randomUUID(),
          question: name.split('/').slice(2).join('/'),
          ...words,
        };
      localStorage.setItem(
        'unsaved-notes',
        JSON.stringify(local ? { [ name ]: made(local) } : {}),
      );
      const asked = indexedDB.open('unsaved-words', 1);
      asked.addEventListener('success', () => {
        const change = asked.result.transaction('words', 'readwrite');
        // null: thrown away, as the build before wrote it
        if (far !== undefined)
          change.objectStore('words').put(made(far), [ 'unsaved-notes', name ]);
        change.addEventListener('complete', () => asked.result.close());
      });
    },
    inLocal,
    onDisk,
  );
  await rest(400);
};
const asksBefore = () =>
  js(() => {
    const event = new Event('beforeunload', { cancelable: true });
    dispatchEvent(event);

    return event.defaultPrevented;
  });
const isRed = () => panel().includes('no room to keep these words');
const tabs = () =>
  JSON.parse(ab('tab', 'list', '--json')).data.tabs.map(({ tabId }) => tabId);
const toTab = async (index) => {
  ab('tab', tabs()[ index ]);
  await rest(300);
};

await open(1);

// no room left
if (part === 'room') {
  await say('typed');
  check(
    'with room: no red line and no question',
    !isRed() && !asksBefore(),
    panel().slice(-300),
  );
  fill();
  await say(' then no room');
  check(
    'no room: a red line says that a reload loses them, and a reload asks',
    (await until(isRed, Boolean)) && asksBefore(),
    panel().slice(-300),
  );
  free();
  await say('.');
  check(
    'room again: neither, and a reload keeps every word',
    !isRed() && !asksBefore(),
    isRed(),
    asksBefore(),
  );
  await reload();
  check(
    'and the words stand',
    (await boxIs('typed then no room.')) === 'typed then no room.',
    box(),
  );
  ab('tab', 'new', `${ page }/ask/1`);
  await isThere();
  await say(' two');
  await toTab(0);
  check(
    'a second tab types on, and the first one follows',
    (await boxIs('typed then no room. two')) === 'typed then no room. two',
    box(),
  );

  // each tab holds words of the first ask that no store took, and there is room again while he types in the first tab
  const lost = [];

  for (let turn = 0; turn < 3; turn += 1) {
    js(() => localStorage.clear());

    for (const tab of [ 1, 0 ]) {
      await toTab(tab);
      await open(1);
    }
    fill();
    await say('alpha');
    await toTab(1);
    await say('bravo');
    await toTab(0);
    js(() =>
      document.querySelector('[data-ask="ask-2"] [data-question]').click(),
    );
    await rest(500);
    focus();
    js(() => {
      for (const name of Object.keys(localStorage))
        if (name.startsWith('fill')) localStorage.removeItem(name);

      document.execCommand('insertText', false, 'mike');
    });
    await rest(500);
    await toTab(1);
    await rest(300);
    const all = js(() => localStorage.getItem('unsaved-notes'));
    if (![ 'alpha', 'bravo', 'mike' ].every((words) => all.includes(words)))
      lost.push(all);
  }
  check(
    'two tabs with words of their own and room again: all of them are kept',
    lost.length === 0,
    lost,
  );
}

// words in the other store of an older build
if (part === 'old') {
  await plant(undefined, { at: 1000, text: 'in the other store' });
  const before = await held();
  await reload();
  const first = await boxIs('in the other store');
  ab('tab', 'new', `${ page }/ask/1`);
  await isThere();
  const second = await boxIs('in the other store');
  await reload();
  check(
    'words in the other store alone stand in the line, in two tabs and after a reload',
    first === 'in the other store' &&
      second === first &&
      (await boxIs(first)) === first,
    first,
    second,
    box(),
  );
  check(
    'and that store is as it was, for the build that wrote it',
    before.includes('in the other store') && (await held()) === before,
    before,
  );
  focus();
  key('Enter');
  await until(async () => (await view()).asks[ 0 ].answer?.notes.length, Boolean);
  await open(1);
  await rest(700);
  const inSecond = box();
  await toTab(0);
  await reload();
  await rest(700);
  check(
    'ticked, they come back in no tab',
    box() === '' &&
      inSecond === '' &&
      (await view()).asks[ 0 ].answer.notes.length === 1,
    box(),
    inSecond,
  );

  await plant(
    { at: 1000, text: 'the older ones' },
    { at: 2000, text: 'the newer ones' },
  );
  await reload();
  const newer = await boxIs('the newer ones');
  const older = beside();
  await reload();
  await rest(700);
  check(
    'two texts for one line: the newer in it, the other beside it, after a reload too',
    newer === 'the newer ones' &&
      older.includes('the older ones') &&
      box() === newer &&
      beside() === older,
    newer,
    older,
    beside(),
  );
  await say('!');
  const kept = beside();
  focus();
  key('Enter');
  await until(
    async () => (await view()).asks[ 0 ].answer?.notes.length,
    (many) => many === 2,
  );
  // the next one that waits opened by itself
  await open(1);
  check(
    'the line is ticked, and the other text is next in it',
    kept === older &&
      (await boxIs('the older ones')) === 'the older ones' &&
      beside() === '',
    kept,
    box(),
    beside(),
  );

  await plant(
    { at: 2000, text: 'the newer ones' },
    { at: 1000, text: 'the older ones' },
  );
  await reload();
  await until(beside, Boolean);
  check(
    'so it is with the older one in the other store',
    box() === 'the newer ones' && beside().includes('the older ones'),
    box(),
    beside(),
  );
  await plant({ at: 1000, text: 'half a' }, { at: 2000, text: 'half a word' });
  await reload();
  check(
    'one that has all of the other stands alone',
    (await boxIs('half a word')) === 'half a word' && beside() === '',
    box(),
    beside(),
  );
  await plant({ text: 'sent in the old build' }, null);
  await reload();
  const isGone = (await boxIs('')) === '';
  await reload();
  await rest(700);
  check(
    'thrown away in the old build with no room, they do not come back',
    isGone && box() === '',
    box(),
  );

  const long = `and no room for them${ ' at all'.repeat(40) }`;
  await plant(undefined, { at: 3000, text: long });
  fill(200);
  await reload();
  check(
    'no room for them here: they stand in the line, and a red line says that a reload loses them',
    (await boxIs(long)) === long && (await until(isRed, Boolean)),
    box(),
    panel().slice(-300),
  );
  const many = (await view()).asks[ 0 ].answer?.notes.length ?? 0;
  focus();
  key('Enter');
  await until(
    async () => (await view()).asks[ 0 ].answer?.notes.length,
    (now) => now > many,
  );
  await open(1);
  await rest(700);
  check('ticked from there, they do not come back', box() === '', box());
  free();

  // room for the note that they were taken, and none for the words
  const wide = `from the other store ${ 'w'.repeat(900) }`;
  await plant(undefined, { at: 4000, text: wide });
  fill(300);
  await reload();
  const inFirst = await boxIs(wide);
  await toTab(1);
  await open(1);
  const inOther = await boxIs(wide);
  await toTab(0);
  await rest(700);
  const isStill = box() === wide && isRed();
  await reload();
  const again = await boxIs(wide);
  await toTab(1);
  await rest(700);
  check(
    'with room for less than them, a second tab takes them from neither',
    inFirst === wide &&
      inOther === wide &&
      isStill &&
      again === wide &&
      box() === wide,
    [ inFirst, inOther, isStill, again, box() ].map((one) => one?.length),
  );
  js(() => localStorage.clear());
  await toTab(0);

  js(() => sessionStorage.setItem('disk', 'silent'));
  await reload();
  await say('no answer');
  await reload();
  check(
    'a store that never answers holds nothing up',
    box().includes('no answer') && !isRed(),
    box(),
  );
}

ab('close');
tally(`full ${ part }`);
