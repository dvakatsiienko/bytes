/**
 * The list of blueprints: `node blueprint-list.mjs <port>`. Each card has a small picture of its own drawing with its levels closed, and says only a
 * title; an empty drawing has an empty well, a broken one its name alone; one that an agent makes comes to an open list. In its own temp folder. Exit 1 on a miss.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';
import { app } from './drive.mjs';

const { ab, call, check, close, fileOf, js, root, serve, tally, until, url } =
  await openRoom();
mkdirSync(join(root, 'frame/vellum'));
const put = (name, parts) =>
  writeFileSync(
    fileOf(name),
    typeof parts === 'string'
      ? parts
      : JSON.stringify({ ...parts, version: 4 }),
  );
const box = (x, y, more) => ({
  at:   [ x, y ],
  size: [ 160, 80 ],
  text: 'one',
  ...more,
});
put('coloured', {
  a1: { from: 'b1', to: 'b2' },
  a2: { colour: 'red', from: 'b2', to: 'c1' },
  b1: box(0, 0, { colour: 'green' }),
  b2: box(400, 0),
  c1: box(400, 240, { colour: 'yellow' }),
});
put('levels', {
  b1: box(0, 0),
  b2: box(32, 72, { in: 's1', text: 'inside' }),
  b3: box(232, 72, { in: 's1', text: 'inside too' }),
  s1: {
    at:     [ 280, 0 ],
    colour: 'blue',
    level:  true,
    size:   [ 200, 80 ],
    text:   'a level',
  },
  s2: { at: [ 0, 200 ], size: [ 400, 200 ], text: 'a section' },
  b4: box(32, 72, { in: 's2' }),
});
put('titled', {
  b1: box(0, 120),
  t1: { at: [ 0, 0 ], size: [ 300, 48 ], text: 'how it all hangs together' },
});
put('empty', {});
put('broken', '{"b1": ');

const cards = () =>
  js(() =>
    Object.fromEntries(
      [ ...document.querySelectorAll('main li') ].flatMap((card) => {
        const link = card.querySelector('a');
        const well = card.querySelector('.well');
        const picture = well?.querySelector('svg');
        if (!link) return [];
        const inWell = [ ...(picture?.children ?? []) ].every((one) => {
          const a = one.getBoundingClientRect();
          const b = well.getBoundingClientRect();

          return (
            a.left >= b.left &&
            a.right <= b.right &&
            a.top >= b.top &&
            a.bottom <= b.bottom
          );
        });

        return [
          [
            link.innerText,
            {
              colours: [
                ...(picture?.querySelectorAll('[data-colour]') ?? []),
              ].map((one) => `${ one.tagName } ${ one.dataset.colour }`),
              hasWell: !!well,
              inWell,
              isWhole: card.scrollWidth <= card.clientWidth,
              shapes:  [ ...(picture?.children ?? []) ]
                .map((one) => one.tagName)
                .join(' '),
              // no shape of it is as good as not there
              unseen: [ ...(picture?.children ?? []) ].filter((one) => {
                const { fill, stroke } = getComputedStyle(one);

                return [ fill, stroke ].every((ink) => ink === 'none');
              }).length,
              words: card.innerText.split('\n').filter(Boolean),
            },
          ],
        ];
      }),
    ),
  );

try {
  await serve();
  await call('', {
    draw: readFileSync(join(app, 'layout/samples/mods.parts'), 'utf8'),
    name: 'mods',
    repo: 'frame',
  });

  for (const [ wide, high ] of [
    [ 1440, 900 ],
    [ 390, 844 ],
  ])
    for (const scheme of [ 'light', 'dark' ]) {
      ab('set', 'viewport', String(wide), String(high));
      ab('set', 'media', scheme);
      ab('open', `${ url }/blueprint`);
      const seen = await until(cards, (now) => Object.keys(now).length === 6);
      const { broken, coloured, empty, levels, mods, titled } = seen;
      const is = `${ scheme }, ${ wide } px`;
      check(
        `${ is }: a drawing shows its own shapes, colours and arrows, whole in its well; a closed level is one shape`,
        coloured?.shapes === 'rect rect ellipse polyline polyline' &&
          coloured.colours.join() ===
            'rect green,ellipse yellow,polyline red' &&
          levels?.shapes === 'rect rect rect rect' &&
          levels.colours.join() === 'rect blue' &&
          mods?.shapes.split(' ').length > 5 &&
          [ coloured, levels, mods, titled ].every(
            ({ inWell, isWhole, unseen }) => inWell && isWhole && unseen === 0,
          ),
        { coloured, levels, mods },
      );
      check(
        `${ is }: an empty one has an empty well, a broken one its name alone, and only a title is said`,
        empty?.hasWell &&
          empty.shapes === '' &&
          !broken?.hasWell &&
          titled?.words.join('|') === 'titled|how it all hangs together' &&
          [ 'broken', 'coloured', 'empty', 'levels', 'mods' ].every(
            (name) => seen[ name ]?.words.join() === name,
          ),
        seen,
      );
    }
  await call('', { draw: 'box one: one', name: 'by-an-agent', repo: 'frame' });
  const more = await until(cards, (now) => 'by-an-agent' in now);
  check(
    'a list that stands open shows a drawing an agent made, with no reload',
    more[ 'by-an-agent' ]?.shapes === 'rect' && Object.keys(more).length === 7,
    Object.keys(more),
  );
} finally {
  await close();
}
tally('blueprint-list');
