// first-pick.mjs all <port> <job> <pid> <session> — another option picked right after a refresh, with a second tab of the job open,
// and with the server's news late. One `✅` or `🐞` line a check.
import { join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('first-pick: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { ab, check, js, key, page, rest, tally, until, view } = drive(
  port,
  job,
  session,
);
const ready = async () => {
  ab('wait', '[data-open] button[aria-pressed]');
  await rest(250);
};
const tabIds = () => {
  const { data, tabs } = JSON.parse(ab('tab', 'list', '--json'));

  return (data?.tabs ?? tabs).map(({ tabId }) => tabId);
};
const picks = () => js(() => window.picks);
const answer = async () => (await view()).asks[ 1 ].answer?.pick ?? null;

ab(
  '--init-script',
  join(import.meta.dirname, 'picks.js'),
  'open',
  `${ page }/ask/2`,
);
await ready();
key('1');
await until(answer, (one) => one === 0);
ab('tab', 'new', `${ page }/ask/2`);
await ready();
const [ one, other ] = tabIds();

const wrong = [];
let last = 0;

for (let turn = 0; turn < 20; turn += 1) {
  ab('tab', turn % 4 < 2 ? one : other);
  ab('reload');
  await ready();
  const next = last === 0 ? 1 : 0;
  js(() => {
    window.picks.splice(0, window.picks.length - 1);
  });
  key(String(next + 1));
  await rest(450);
  const seen = await picks();
  if (seen.join() !== `${ last },${ next }`) wrong.push({ next, seen, turn });
  last = next;
}
check(
  'another option right after a refresh, twenty times over two tabs: the old one never shows again',
  wrong.length === 0,
  wrong.length,
  wrong.slice(0, 4),
);

js(() => {
  localStorage.setItem('late-by', '1000');
});
const late = [];

for (let turn = 0; turn < 4; turn += 1) {
  // B in one tab, and C in the other before the server's news of B is there
  const shown = {};

  for (const [ tab, pick ] of [
    [ one, (last + 1) % 2 ],
    [ other, last ],
  ]) {
    ab('tab', tab);
    js(() => {
      window.picks.splice(0, window.picks.length - 1);
    });
    key(String(pick + 1));
    shown[ tab ] = pick;
  }
  await rest(2600);
  const ends = {};

  for (const tab of [ one, other ]) {
    ab('tab', tab);
    ends[ tab ] = await picks();
  }
  const saved = await answer();
  const isRight =
    saved === last &&
    Object.values(ends).every((all) => all.at(-1) === last && all.length <= 3);
  if (!isRight) late.push({ ends, last, saved });
}
check(
  'with the news a second late and out of order, B in one tab and C in the other: both and the file end on C',
  late.length === 0,
  late,
);

ab('close');
tally('first-pick');
