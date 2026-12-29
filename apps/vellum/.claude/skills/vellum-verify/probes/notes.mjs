// notes.mjs all <port> <design> <pid> <session> — what stands in the open decision can be pressed where he sees it: his notes with their «edit» and the choices,
// none of them under the line where he types, in a wide window and on a phone. One `✅` or `🐞` line a check.
import { readFileSync, writeFileSync } from 'node:fs';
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
  rest,
  tally,
  type,
  until,
  view,
  write,
} = drive(port, design, session);

const decisionsPath = join(design, 'decisions.json');
const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
const FOUR = [ 'one', 'two', 'three', 'four' ];
const own = [
  [ 'ask-10', FOUR.slice(0, 2) ],
  [ 'ask-11', FOUR ],
  [ 'ask-12', FOUR ],
  // taller than the list of a wide window too
  [ 'ask-13', FOUR, 'so it is said at length, line after line. '.repeat(20) ],
];
const NOTED = [ 'ask-10', 'ask-11', 'ask-13' ];

for (const [ id, options, why ] of own)
  decisions.decisions.push({
    ...decisions.decisions[ 0 ],
    ...(why && { why }),
    id,
    options,
    question:  `${ id }: ${ decisions.decisions[ 0 ].question }`,
    recommend: 0,
  });
writeFileSync(decisionsPath, JSON.stringify(decisions));
const screen = join(design, decisions.screens, decisions.decisions[ 0 ].screen);
writeFileSync(
  screen,
  readFileSync(screen, 'utf8').replace(
    '</x-dc>',
    `${ own.map(([ id ]) => `<p id="${ id }">x</p>`).join('') }</x-dc>`,
  ),
);

/** of the open decision: the buttons in sight that something lies over at their middle, how many «edit» he sees whole, and whether its question is seen */
const stands = () =>
  js(() => {
    const list = document.querySelector('.decision-list');
    const { bottom, top } = list.getBoundingClientRect();
    // what has scrolled under the line of the settled ones is out of sight
    const settled = list
      .querySelector('[data-settled]')
      ?.getBoundingClientRect().bottom;
    const room = { bottom, top: Math.max(top, settled ?? top) };
    const line = list.querySelector('.note-bar');
    const buttons = [ ...list.querySelectorAll('button:enabled') ].map((one) => {
      const box = one.getBoundingClientRect();
      const y = box.y + box.height / 2;

      return {
        isFree: one.contains(
          document.elementFromPoint(box.x + box.width / 2, y),
        ),
        // one that lies wholly under the line is out of sight like all below it; half under, it is cut
        isInRoom:
          box.height > 0 &&
          y > room.top &&
          y < room.bottom &&
          (line.contains(one) || box.top < line.getBoundingClientRect().top),
        isWhole: box.top >= room.top && box.bottom <= room.bottom,
        name:    one.ariaLabel ?? one.innerText.replaceAll('\n', ' '),
      };
    });
    const question = list
      .querySelector('[data-open] [data-question]')
      .getBoundingClientRect();

    return {
      asksIt: question.bottom > room.top && question.bottom < room.bottom,
      edits:  buttons.filter(
        ({ isFree, isWhole, name }) =>
          name.startsWith('edit your note') && isFree && isWhole,
      ).length,
      // the page itself never moves for it
      head: Math.round(
        document.querySelector('aside header')?.getBoundingClientRect().top ??
          0,
      ),
      under: buttons
        .filter(({ isFree, isInRoom }) => isInRoom && !isFree)
        .map(({ name }) => name),
    };
  });

await until(view, ({ decisions: all }) => all?.length === 7);

for (const id of NOTED)
  for (const note of [ 'the first of two notes', 'and the second one' ])
    await write('answer', { id, isReady: true, note, pick: 0 });

for (const [ width, height ] of [
  [ 1440, 900 ],
  [ 390, 844 ],
]) {
  ab('set', 'viewport', String(width), String(height));
  ab('open', page);
  ab('wait', 'aside li');
  const seen = {};
  const at = async (id) => {
    move(`/decision/${ id.slice(4) }`);
    await rest(600);

    return stands();
  };

  // one after the other, so each opens from where the last one left the list
  for (const [ id ] of own) seen[ id ] = await at(id);
  const heads = new Set(Object.values(seen).map(({ head }) => head));
  check(
    `at ${ width } px the two notes of a decision stand above the line, each «edit» ready for a press`,
    NOTED.every((id) => seen[ id ].edits >= 2),
    seen,
  );
  check(
    `at ${ width } px no choice and no «edit» in sight lies under something, the head stays, and one with no note shows its question`,
    Object.values(seen).every(({ under }) => under.length === 0) &&
      heads.size === 1 &&
      seen[ 'ask-12' ].asksIt,
    seen,
  );
  const id = width === 390 ? 'ask-11' : 'ask-13';
  await at(id);
  const before = seen[ id ].edits;
  ab('focus', 'aside [data-open] textarea');
  type('one more');
  key('Enter');
  await rest(900);
  const [ open ] = js(() => [
    document.querySelector('[data-open]')?.dataset.decision,
  ]);
  const more = open === id ? stands() : await at(id);
  check(
    `at ${ width } px a note he adds stands above the line too`,
    more.edits > before && more.under.length === 0,
    { more, open },
  );
}
const lies = () => js(() => document.querySelector('.decision-list').scrollTop);
ab('set', 'viewport', '1440', '900');
move('/decision/13');
await rest(600);
js(() => document.querySelector('.decision-list').scrollBy(0, -120));
const [ settledAt, scrolled ] = [ lies(), await rest(300).then(lies) ];
ab('set', 'viewport', '1440', '890');
await rest(400);
check(
  'a window made a little smaller leaves the list where he scrolled it',
  scrolled > 0 && Math.abs(lies() - scrolled) < 2,
  { now: lies(), scrolled, settledAt },
);
ab('close');
tally('notes');
