// full.mjs tabs|disk|late <port> <job> <pid> <session> — a browser with no room left, one job open in two tabs, and a disk that is
// slow, silent or holds words of an older build: one `✅` or `🐞` line a check. A tab's `sessionStorage.disk` says how its
// IndexedDB answers: a number of ms late, `silent`, or as it is.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('full: tabs|disk|late <port> <job> <pid> <session>');
  process.exit(2);
}
const script = join(dirname(job), 'disk.js');
writeFileSync(
  script,
  `(() => {
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...given) {
    const how = sessionStorage.getItem('disk');
    if (!how) return open.apply(this, given);
    const late = new EventTarget();
    if (how !== 'silent') setTimeout(() => {
      const real = open.apply(this, given);
      Object.defineProperty(late, 'result', { get: () => real.result });
      for (const kind of [ 'upgradeneeded', 'success', 'error' ])
        real.addEventListener(kind, () => late.dispatchEvent(new Event(kind)));
    }, Number(how));
    return late;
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
const fill = () =>
  js(() => {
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
  });
const free = () =>
  js(() => {
    for (const name of Object.keys(localStorage))
      if (name.startsWith('fill')) localStorage.removeItem(name);
  });
const disk = (how) => js((said) => sessionStorage.setItem('disk', said), how);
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

// two tabs, no room
if (part === 'tabs') {
  fill();
  await say('abc');
  ab('tab', 'new', `${ page }/ask/1`);
  await isThere();
  check(
    'no room: a second tab has the words of the first',
    (await boxIs('abc')) === 'abc',
    box(),
  );
  await say(' def');
  await toTab(0);
  check(
    'and the first follows the second',
    (await boxIs('abc def')) === 'abc def',
    box(),
  );
  ab('open', `${ page }/ask/2`);
  await isThere();
  await say('two');
  await toTab(1);
  await reload();
  check(
    'words under another ask in tab one leave tab two’s last ones',
    (await boxIs('abc def')) === 'abc def',
    box(),
  );
  await say(' ghi');
  await toTab(0);
  free();
  await say('!');
  await toTab(1);
  await reload();
  check(
    'room again: tab one’s next key brings the newest of both',
    (await boxIs('abc def ghi')) === 'abc def ghi',
    box(),
  );
  fill();
  focus();
  key('Enter');
  await until(async () => (await view()).asks[ 0 ].answer?.notes.length, Boolean);
  await toTab(0);
  await say('?');
  await open(1);
  check(
    'ticked in tab two, they come back in no tab',
    box() === '' && (await view()).asks[ 0 ].answer.notes.length === 1,
    box(),
  );
  await open(2);
  check('and the other line stands', box() === 'two!?', box());
  await toTab(1);
  ab('tab', 'close');
  await toTab(0);
  free();
}

// what an earlier page left on the disk
if (part === 'disk') {
  await open(1);
  await plant({ at: 2000, text: 'newer words' }, { at: 1000, text: 'older' });
  await reload();
  await rest(700);
  check(
    'older words on the disk leave the newer ones',
    box() === 'newer words',
    box(),
  );
  await reload();
  await plant(
    { at: 1000, text: 'older' },
    { at: 2000, text: 'newer on the disk' },
  );
  await reload();
  check(
    'newer ones on the disk come back',
    (await boxIs('newer on the disk')) === 'newer on the disk',
    box(),
  );
  await plant({ text: 'said in the old build' }, { text: 'and on its disk' });
  await reload();
  await rest(700);
  check(
    'an older build wrote no time: both stay',
    box() === 'and on its disk\nsaid in the old build',
    box(),
  );

  await plant({ text: 'sent in the old build' }, null);
  await reload();
  await rest(700);
  const isGone = box() === '';
  await reload();
  await rest(700);
  check(
    'sent or rubbed out in the old build with no room, they do not come back',
    isGone && box() === '',
    box(),
  );

  await say('told late');
  js(() => {
    window.lateLine = Object.entries(
      JSON.parse(localStorage.getItem('unsaved-notes')),
    );
  });
  focus();
  ab('press', 'Meta+a');
  js(() => document.activeElement.select());
  ab('press', 'Backspace');
  await rest(300);
  js(() => {
    const tab = new BroadcastChannel('unsaved-notes');
    tab.postMessage({
      isStored: false,
      lines:    window.lateLine.map(([ name, draft ]) => [
        name,
        { at: draft.at, draft },
      ]),
    });
  });
  await rest(500);
  check(
    'a tab that slept tells of a line that is gone since: it stays gone',
    box() === '',
    box(),
  );

  // ticked with no room, while a long line elsewhere is on the disk alone
  await plant({ text: 'said in the old build' });
  await reload();
  await open(2);
  fill();
  await say(
    'a line that is much longer than the other one, so no tick makes room for it',
  );
  await open(1);
  await boxIs('said in the old build');
  js(() => {
    const line = document.querySelector('aside [data-open] textarea');
    line.focus();
    line.select();
  });
  ab('press', 'Backspace');
  await rest(600);
  await reload();
  await rest(700);
  check(
    'rubbed out with no room, words of an older build do not come back',
    box() === '',
    box(),
  );
  free();

  // a disk that takes its time
  await plant({ at: 1000, text: 'abc' }, { at: 2000, text: 'abc def' });
  disk('1200');
  await reload();
  focus();
  type('X');
  check('a key before the disk is read lands', box() === 'abcX', box());
  await rest(5000);
  check(
    'and what the disk held stands beside it',
    box() === 'abc def\nabcX',
    box(),
  );

  // a disk that never answers
  disk('silent');
  await reload();
  await rest(3500);
  check(
    'a silent disk with room: no red line and no question',
    !isRed() && !asksBefore(),
    isRed(),
    asksBefore(),
  );
  await say(' and');
  fill();
  await say(' then no room');
  check('no room: a reload asks at once', asksBefore());
  await until(isRed, Boolean);
  check('and a red line says so', isRed(), panel().slice(-300));
  free();
  await say('.');
  await rest(300);
  check(
    'room again: neither',
    !isRed() && !asksBefore(),
    isRed(),
    asksBefore(),
  );
  await reload();
  check('and the words stand', box().endsWith('and then no room.'), box());
}

if (part === 'late') {
  disk('4000');
  await reload();
  fill();
  await say('late');
  await until(isRed, Boolean);
  const wasRed = isRed();
  ab('tab', 'new', `${ page }/ask/1`);
  await isThere();
  check(
    'a tab opened now has what the first one alone holds',
    (await boxIs('late')) === 'late',
    box(),
  );
  await rest(700);
  await reload();
  check(
    'and keeps it on a disk that answers',
    (await boxIs('late')) === 'late',
    box(),
  );
  // it is read while the first tab ticks
  disk('1500');
  ab('reload');
  await toTab(0);
  focus();
  key('Enter');
  await until(async () => (await view()).asks[ 0 ].answer?.notes.length, Boolean);
  await toTab(1);
  await rest(5500);
  check(
    'ticked while a second tab still reads the disk, they do not come back',
    box() === '',
    box(),
  );
  await toTab(0);
  await until(isRed, (red) => !red);
  await say('more');
  await until(isRed, Boolean);
  const isRedAgain = isRed();
  disk('0');
  await until(isRed, (red) => !red);
  await until(isRed, (red) => !red);
  check(
    'refused once and taken later: the red line and the question go by themselves',
    wasRed && isRedAgain && !isRed() && !asksBefore(),
    wasRed,
    isRedAgain,
    isRed(),
    asksBefore(),
  );
}

ab('close');
tally(`full ${ part }`);
