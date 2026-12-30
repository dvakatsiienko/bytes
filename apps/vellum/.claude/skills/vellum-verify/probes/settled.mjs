// settled.mjs all <port> <design> <pid> <session> — decisions he is done with step aside, and one switch brings them back:
// by its key, the mouse and Tab, over a send, a reload, a second tab, another design and a new round. One `✅` or `🐞` line a check.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const {
  ab,
  check,
  js,
  key,
  move,
  page,
  press,
  rest,
  tally,
  type,
  until,
  view,
  write,
} = drive(port, design, session);

/** the list as he sees it, the line over it, and what the counts say */
const seen = () =>
  js(() => {
    const line = document.querySelector('[data-settled]');
    const one = document.querySelector('[data-decision][data-open]');

    return {
      bar:   document.querySelector('[data-waiting]')?.innerText ?? '',
      count: line ? Number(line.dataset.settled) : 0,
      ids:   [ ...document.querySelectorAll('[data-decision]') ]
        .map(({ dataset }) => dataset.decision)
        .join(' '),
      isOn:  line?.querySelector('[role=switch]')?.ariaChecked === 'true',
      open:  one?.dataset.decision ?? '',
      path:  location.pathname.split('/').slice(2).join('/'),
      title: document.title,
      tab:   document
        .querySelector('aside nav')
        .innerText.replaceAll(/\s+/gu, ' '),
    };
  });
const once = (isWanted) => until(seen, isWanted);
const go = async (to) => {
  ab('open', `${ page }${ to }`);
  ab('wait', 'aside');
  await rest(1200);
};
const reload = async () => {
  ab('reload');
  ab('wait', 'aside');
  await rest(1200);
};
const answer = (id) =>
  write('answer', { id, isReady: true, note: '', pick: 0 });
const switchSpot = () =>
  js(() => {
    const { height, width, x, y } = document
      .querySelector('[data-settled]')
      .getBoundingClientRect();

    // the words of the line, not the switch itself
    return [ x + width / 5, y + height / 2 ];
  });

const decisionsPath = join(design, 'decisions.json');
const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
const LONG =
  'the second one, with the wide column left as it is and the small one under it, since that is how he reads the page from top to bottom';
decisions.decisions[ 0 ].question =
  'which of the two layouts should the voice page open with, once the list is longer than the window?';
decisions.decisions[ 0 ].options[ 0 ] = LONG;
writeFileSync(decisionsPath, JSON.stringify(decisions));
// the fixture's third has no pin, and here all three are his to answer
const third = join(
  design,
  decisions.screens,
  decisions.decisions.find(({ id }) => id === 'ask-3').screen,
);
writeFileSync(
  third,
  readFileSync(third, 'utf8').replace(/<div (?!id)/u, '<div id="ask-3" '),
);
cpSync(design, `${ design }-two`, { recursive: true });
const two = drive(port, `${ design }-two`, session);
await go('/decision/1');
const first = await seen();
check(
  'none settled: every decision in the list, and no line',
  first.ids === 'ask-1 ask-2 ask-3' && first.count === 0,
  first,
);

await answer('ask-1');
await answer('ask-2');
await write('send', { key: crypto.randomUUID() });
const sent = await once(({ bar }) => bar.includes('waits for you'));
await rest(400);
const still = await seen();
check(
  'two sent in one press stay where they are, and no line comes over them',
  still.ids === 'ask-1 ask-2 ask-3' && still.count === 0,
  sent,
  still,
);

await reload();
await move('');
const hidden = await once(({ path }) => path === '');
check(
  'after a reload the settled are away, the line says how many, and the counts are as they were',
  hidden.ids === 'ask-3' &&
    hidden.count === 2 &&
    !hidden.isOn &&
    hidden.bar === '1 waits for you' &&
    still.bar === '1 waits for you' &&
    hidden.tab === still.tab &&
    hidden.title === still.title,
  hidden,
  still,
);

await move('/decision/3');
await once(({ open }) => open === 'ask-3');
await key('j');
await rest(300);
const walked = await seen();
await move('/decision/1');
const linked = await once(({ open }) => open === 'ask-1');
await key('j');
const left = await once(({ open }) => open === 'ask-3');
check(
  'the walking keys go over the shown alone; a link to a settled decision shows that one, open, and the switch stays off',
  walked.open === 'ask-3' &&
    linked.ids === 'ask-1 ask-3' &&
    !linked.isOn &&
    left.ids === 'ask-3',
  walked,
  linked,
  left,
);

await move('/decision/1');
await once(({ open }) => open === 'ask-1');
const inLine = '[data-decision=ask-1] textarea';
await js((line) => document.querySelector(line).focus(), inLine);
type('wait');
await go('/decision/3');
const worded = await seen();
await move('/decision/1');
await once(({ open }) => open === 'ask-1');
await js((line) => {
  document.querySelector(line).focus();
  document.querySelector(line).select();
}, inLine);
ab('press', 'Backspace');
await go('/decision/3');
const unworded = await seen();
check(
  'a sent one with words he did not tick stays in the list over a reload; rubbed out, it goes with the next',
  worded.ids === 'ask-1 ask-3' && unworded.ids === 'ask-3',
  worded,
  unworded,
);

await key('s');
const byKey = await once(({ isOn }) => isOn);
const inSight = await js(() => {
  const row = document.querySelector('[data-open]').getBoundingClientRect();
  const list = document.querySelector('[data-list]').getBoundingClientRect();

  return row.top >= list.top - 1 && row.top < list.bottom;
});
press(switchSpot());
const byMouse = await once(({ isOn }) => !isOn);
const focus = await js(() => document.activeElement.tagName);
await js(() => document.querySelector('[data-settled] [role=switch]').focus());
ab('press', 'Space');
const byTab = await once(({ isOn }) => isOn);
check(
  '`s`, the mouse and the keyboard turn it on and off; old places, the open one in sight, no focus kept by a click',
  byKey.ids === 'ask-1 ask-2 ask-3' &&
    byKey.open === 'ask-3' &&
    inSight &&
    byMouse.ids === 'ask-3' &&
    focus === 'BODY' &&
    byTab.ids === 'ask-1 ask-2 ask-3',
  byKey,
  inSight,
  byMouse,
  focus,
  byTab,
);

for (const [ width, high ] of [
  [ 1440, 900 ],
  [ 768, 900 ],
  [ 390, 844 ],
]) {
  ab('set', 'viewport', String(width), String(high));
  await go('/decision/3');
  const row = await js(() => {
    const li = document.querySelector('[data-decision="ask-1"]');
    const [ question, said ] = [ '[data-question]', '[data-said]' ].map((one) =>
      li.querySelector(one),
    );
    const answer = [ ...said.children ].map((one) => one.textContent);

    return {
      answer,
      isLine: question.getBoundingClientRect().height < 24,
      isInside:
        said.getBoundingClientRect().right <= li.getBoundingClientRect().right,
      isUnder:
        said.getBoundingClientRect().top >=
        question.getBoundingClientRect().bottom - 4,
      isWhole: said.scrollHeight <= said.clientHeight + 1,
      mark:    li.querySelector('[data-mark]').title,
      text:    li.innerText,
      whole:   question.title,
    };
  });
  check(
    `at ${ width } px a settled one has its question on one line and his answer whole under it`,
    row.isLine &&
      row.isInside &&
      row.isUnder &&
      row.isWhole &&
      row.answer.join('|').includes(LONG) &&
      row.mark === 'sent' &&
      row.whole.startsWith('which of the two layouts') &&
      row.whole.endsWith('decision-1'),
    row,
  );
}

ab('set', 'viewport', '1280', '560');
await move('/decision/1');
await once(({ open }) => open === 'ask-1');
await js(() => [ ...document.querySelectorAll('[data-list] a') ].at(-1).focus());
/** each stop up the list by Shift+Tab, and whether some of it shows */
const stops = [];

for (let step = 0; step < 12; step += 1) {
  const stop = await js(() => {
    const at = document.activeElement;
    const bar = document.querySelector('.settled-bar').getBoundingClientRect();
    if (at.matches('[role=switch]') || !at.closest('[data-list]')) return null;
    const { bottom } = at.getBoundingClientRect();

    return [ at.innerText.slice(0, 20), bottom > bar.bottom + 8 ];
  });
  if (!stop) break;
  stops.push(stop);
  ab('press', 'Shift+Tab');
}
check(
  'in a low window no stop of Shift+Tab stands behind the line',
  stops.length > 4 && stops.every(([ , isSeen ]) => isSeen),
  stops,
);
ab('set', 'viewport', '1280', '633');
await key('s');
const closed = await once(({ open }) => open === '');
await move('/decision/1');
const byLink = await once(({ open }) => open === 'ask-1');
await reload();
const byLinkAgain = await seen();
await key('s');
const on = await once(({ isOn }) => isOn);
check(
  'off with a settled decision open closes that one too; its link, and a reload there, still show it with the switch off',
  closed.ids === 'ask-3' &&
    closed.path === '' &&
    byLink.ids === 'ask-1 ask-3' &&
    byLinkAgain.ids === 'ask-1 ask-3' &&
    !byLinkAgain.isOn &&
    on.open === 'ask-1',
  closed,
  byLink,
  byLinkAgain,
  on,
);
await move('/decision/3');

await js(() => document.activeElement.blur());
await reload();
const kept = await seen();
ab('tab', 'new', page);
ab('wait', 'aside');
await rest(1000);
const second = await seen();
await key('s');
await once(({ isOn }) => !isOn);
ab('tab', 't1');
const told = await once(({ isOn }) => !isOn);
await key('s');
await once(({ isOn }) => isOn);
ab('tab', 't2');
ab('open', `${ page }-two`);
ab('wait', 'aside');
await key('s');
await rest(600);
const none = await seen();
await two.write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
await two.write('send', { key: crypto.randomUUID() });
await reload();
const other = await seen();
ab('tab', 't1');
await key('s');
await once(({ isOn }) => !isOn);
ab('tab', 't2');
ab('tab', 'close');
ab('tab', 't1');
check(
  'a reload and a second tab keep his choice; another design has its own, and with none settled the key does nothing',
  kept.isOn &&
    second.isOn &&
    !told.isOn &&
    told.ids === 'ask-3' &&
    none.ids === 'ask-1 ask-2 ask-3' &&
    none.count === 0 &&
    !other.isOn &&
    other.count === 1,
  kept,
  second,
  told,
  none,
  other,
);

await write('reopen', {
  id:         'ask-1',
  key:        crypto.randomUUID(),
  sawApplied: '',
});
const back = await once(({ count }) => count === 1);
await answer('ask-1');
await rest(700);
const again = await seen();
check(
  'one that is open again is back in the list by itself, and stays there with its old answer in force',
  back.ids === 'ask-1 ask-3' &&
    again.ids === 'ask-1 ask-3' &&
    again.count === 2,
  back,
  again,
);

writeFileSync(
  decisionsPath,
  JSON.stringify({ ...decisions, round: decisions.round + 1 }),
);
const landed = await once(({ ids }) => ids === 'ask-3');
check(
  'a new round puts away what was settled since',
  landed.count === 2 && landed.ids === 'ask-3',
  landed,
);

await js(() => document.querySelector('[data-settled] [role=switch]').focus());
ab('press', 'Meta+Enter');
await until(
  async () => (await view()).decisions.at(-1).stand,
  (stand) => stand === 'sent',
);
const withCommand = await seen();
check(
  '⌘Enter sends the open decision, and leaves the switch that has the focus as it is',
  !withCommand.isOn && (await view()).decisions.at(-1).stand === 'sent',
  withCommand,
);

await go('');
const done = await seen();
const words = await js(() => document.querySelector('aside').innerText);
check(
  'with every decision settled the panel says how many, and nothing else about them',
  done.ids === '' &&
    done.count === 3 &&
    words.includes('3 settled') &&
    !/every|answered|made|open/u.test(words),
  done,
  words,
);
tally('settled');
