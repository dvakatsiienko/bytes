// design-cards.mjs all <port> <design> <pid> <session> — the list of designs: why each one wants him, in its first question or comment, and nothing on
// a quiet one, in a wide and a narrow window, light and dark. One `✅` or `🐞` line a check.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const { ab, check, js, tally, until, vellumOrThrow } = drive(
  port,
  design,
  session,
);

const LONG = 'which of the two rows of sliders stays, '.repeat(9).trim();
const given = JSON.parse(readFileSync(join(design, 'decisions.json'), 'utf8'));
/** one more design beside the first, with its questions, and an agent's comment where it has one */
const make = (name, decisions, ...comments) => {
  const dir = join(dirname(design), name);
  cpSync(design, dir, { recursive: true });
  writeFileSync(
    join(dir, 'decisions.json'),
    JSON.stringify({ ...given, decisions, round: 7 }),
  );
  const main = join(dir, 'screens/Main.dc.html');
  writeFileSync(
    main,
    readFileSync(main, 'utf8').replace(
      '</x-dc>',
      '<p id="ask-8">a</p><p id="ask-9">b</p></x-dc>',
    ),
  );

  for (const comment of comments)
    vellumOrThrow([
      'comments',
      dir,
      'open',
      '--as',
      'clio',
      'Main',
      'Jessica',
      comment,
    ]);
};
const [ one ] = given.decisions;
const more = [
  { ...one, id: 'ask-8' },
  { ...one, id: 'ask-9' },
];
make('quiet', []);
make('three', [{ ...one, question: LONG }, ...more ]);
make(
  'talk',
  [],
  'is [this voice](https://example.com) the one?',
  'and a later one',
);
make('both', [{ ...one, question: 'dark or light?' }, ...more ], 'and here?');

/** each card by its design: its words in sight, its numbers, its lamp, the lines its question stands on */
const cards = () =>
  js(() =>
    Object.fromEntries(
      [ ...document.querySelectorAll('main li') ].map((card) => {
        const words = card.querySelector('.line-clamp-2');

        return [
          card.querySelector('a').innerText,
          {
            counts: [
              ...card.querySelectorAll('.bg-primary > [aria-hidden]'),
            ].map((node) => node.innerText),
            // the small drop a comment has on a screen
            drops: [ ...card.querySelectorAll('.bg-primary') ]
              .filter(
                (node) =>
                  getComputedStyle(node).borderBottomLeftRadius === '3px',
              )
              .map((node) => node.lastChild.innerText),
            hover:   card.querySelector('a').title,
            isLit:   !!card.querySelector('.lamp'),
            isWhole: card.scrollWidth <= card.clientWidth,
            lines:   words
              ? Math.round(words.getBoundingClientRect().height / 20)
              : 0,
            picture: card.querySelector('iframe')?.src.split('/').at(-1),
            says:    [ ...card.querySelectorAll('p, time, a ~ span') ]
              .map((node) => node.innerText.replaceAll('\n', ' ').trim())
              .filter(Boolean),
            words: words?.innerText,
          },
        ];
      }),
    ),
  );

for (const [ wide, high ] of [
  [ 1440, 900 ],
  [ 390, 844 ],
])
  for (const scheme of [ 'light', 'dark' ]) {
    ab('set', 'viewport', String(wide), String(high));
    ab('set', 'media', scheme);
    ab('open', `http://localhost:${ port }/`);
    const seen = await until(cards, (now) => Object.keys(now).length === 5);
    const { both, quiet, talk, three } = seen;
    check(
      `${ scheme }, ${ wide } px: a quiet design has its name, its round and its time alone, and stands behind the ones that wait`,
      quiet &&
        !quiet.isLit &&
        quiet.counts.length === 0 &&
        quiet.hover === '' &&
        quiet.says.every((words) => /^round 7$|^[\d:]+$|\d/u.test(words)) &&
        !/wait|nothing/u.test(quiet.says.join(' ')) &&
        Object.keys(seen).at(-1) === 'quiet',
      quiet,
      Object.keys(seen),
    );
    check(
      `${ scheme }, ${ wide } px: one that waits says its first question on two lines at most, a comment where it has no question, and bare numbers, the comments' in a drop`,
      three?.words?.startsWith('which of the two rows') &&
        three.lines === 2 &&
        three.counts.join() === '3' &&
        three.hover.startsWith('3 decisions: ') &&
        talk?.words === 'is this voice the one?' &&
        talk.counts.join() === '2' &&
        both?.words === 'dark or light?' &&
        both.counts.join() === '3,1' &&
        three.drops.length === 0 &&
        talk.drops.join() === '2 comments' &&
        both.drops.join() === '1 comment' &&
        both.hover.startsWith('3 decisions, 1 comment: ') &&
        [ both, talk, three ].every(({ isLit, isWhole }) => isLit && isWhole),
      { both, talk, three },
    );
  }
js(() => document.querySelector('a[href="/talk"]').click());
const path = await until(
  () => js(() => location.pathname),
  (now) => now !== '/' && now !== '/talk',
);
check(
  'a press on a card with comments alone opens the one whose words it says',
  path === '/talk/comment/1',
  path,
);
tally('design-cards');
