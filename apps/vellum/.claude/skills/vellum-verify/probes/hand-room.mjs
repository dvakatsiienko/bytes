import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';
import { handOn } from './hand.mjs';

/** a drawing `map`, empty with `draw` null, in a temp folder of a check's own, its server on `port`, and a hand on its page */
export const openHandRoom = async (port, name, draw = DRAW) => {
  const root = mkdtempSync(join(tmpdir(), `vellum-canvas-${ name }-`));
  const takes = join(root, 'jobs/own/takes');

  for (const dir of [ 'frame', 'jobs/own/replies', 'jobs/own/takes' ])
    mkdirSync(join(root, dir), { recursive: true });

  for (const [ board, high ] of [
    [ 'a', 900 ],
    [ 'tall', 844 ],
  ])
    writeFileSync(
      join(takes, `${ board }.dc.html`),
      `<!doctype html><html><body style="margin:0;height:${ high }px">a</body></html>`,
    );
  writeFileSync(
    join(takes, 'canvas.json'),
    JSON.stringify({
      boards: {
        'a.dc.html':    { h: 900, title: 'a', w: 1440, x: 0, y: 0 },
        'tall.dc.html': { h: 844, title: 'tall', w: 390, x: 1500, y: 0 },
      },
    }),
  );
  writeFileSync(
    join(root, 'jobs/own/asks.json'),
    JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
  );
  const url = `http://localhost:${ port }`;
  const file = join(root, 'frame/vellum/map.canvas.json');
  const { ab, check, rest, tally, until } = drive(
    port,
    join(root, 'jobs/none'),
    `canvas-${ name }-${ port }`,
  );
  const call = async (path, body) =>
    (
      await fetch(`${ url }/api/canvases${ path }`, {
        ...(body && {
          body:    JSON.stringify(body),
          headers: { 'content-type': 'application/json' },
          method:  'POST',
        }),
      })
    ).json();
  let edits = 0;
  const told = [];
  const edit = async (body) => {
    edits += 1;
    const said = await call('/map/edit', {
      by: 'clio',
      id: `clio-${ edits }`,
      ...body,
    });
    if (!said.edit && !said.changes) told.push([ body.does, said ]);

    return said;
  };
  const filed = async () => (await call('/map')).parts;
  const hisEdits = () => {
    const log = readdirSync(join(root, 'data'), { recursive: true }).find(
      (one) => one.endsWith('edits.jsonl'),
    );
    if (!log) return 0;

    return new Set(
      readFileSync(join(root, 'data', log), 'utf8')
        .split('\n')
        .filter((line) => line.includes('"by":"dima"'))
        .map((line) => JSON.parse(line).id),
    ).size;
  };

  const hand = {};
  /** the whole picture, as it stands on the screen */
  const look = () =>
    hand.js(() => {
      const rect = (node) => {
        const { height, width, x, y } = node.getBoundingClientRect();

        return [ x, y, width, height ].map((one) => Math.round(one * 10) / 10);
      };
      const zoom = Number(
        /scale\((?<by>[\d.]+)\)/u.exec(
          document.querySelector('.react-flow__viewport').style.transform,
        ).groups.by,
      );

      return {
        cursor: getComputedStyle(document.querySelector('.drawing')).cursor,
        isHeld: document.querySelector('[data-in-hand]') !== null,
        landing:
          document.querySelector('[data-landing]') &&
          rect(document.querySelector('[data-landing]')),
        line:  document.querySelector('[data-landing] line') !== null,
        loose: [
          ...document.querySelectorAll('.react-flow__edge path.arrow'),
        ].filter((path) => {
          const matrix = path.getScreenCTM();
          const long = path.getTotalLength();
          const ends = [ 0, long ].map((far) => {
            const { x, y } = path.getPointAtLength(far).matrixTransform(matrix);

            return [ x, y ];
          });

          // each end stands on the edge of a part
          return !ends.every(([ x, y ]) =>
            [ ...document.querySelectorAll('.react-flow__node') ].some((node) => {
              const at = node.getBoundingClientRect();
              const off = Math.max(
                at.left - x,
                x - at.right,
                at.top - y,
                y - at.bottom,
              );

              // a place on a round part lies on its own outline, inside of its box
              const isOnRound =
                node.classList.contains('react-flow__node-circle') &&
                Math.abs(
                  Math.hypot(
                    (2 * (x - at.left)) / at.width - 1,
                    (2 * (y - at.top)) / at.height - 1,
                  ) - 1,
                ) <
                  4 / at.height;

              // and by a rounded corner a little inside of it; `canvas-ends` holds the very point
              return (off < 2 && off > -7 * zoom - 1) || isOnRound;
            }),
          );
        }).length,
        parts: Object.fromEntries(
          [ ...document.querySelectorAll('.react-flow__node') ].map((node) => [
            node.dataset.id,
            rect(node),
          ]),
        ),
        path:     location.pathname.replace('/canvas/map', ''),
        selected: getSelection().toString(),
        unsent:   Object.keys(localStorage).filter((key) =>
          key.startsWith('unsent-press/'),
        ).length,
        view: document.querySelector('.react-flow__viewport').style.transform,
        zoom,
      };
    });
  /** once nothing moves any more and all is saved */
  const settled = async () => {
    let before = '';

    for (let tries = 0; tries < 40; tries += 1) {
      const now = await look();
      const text = JSON.stringify(now);
      if (text === before && now.unsent === 0) return now;
      before = text;
      await rest(120);
    }

    return JSON.parse(before);
  };
  const open = async (path = '') => {
    ab('open', `${ url }/canvas/map${ path }`);
    hand.close?.();
    Object.assign(hand, await handOn(ab, url));

    for (let tries = 0; tries < 50; tries += 1) {
      const isThere = await hand.js(
        (one) => document.querySelector(one) !== null,
        draw === null ? '.react-flow__viewport' : '.react-flow__node',
      );
      if (isThere) break;
      await rest(100);
    }

    return settled();
  };
  /** words for the shape he has just drawn: the tool put down, and Enter on the part, which is picked once it has its number */
  const sayOnNew = async (words) => {
    const tap = async (key, modifiers = 0) => {
      await hand.key('keyDown', key, modifiers);
      await hand.key('keyUp', key, modifiers);
      await hand.frame();
    };
    const { path } = await settled();
    await tap('Escape');
    // Enter alone goes into a section
    await tap('Enter', path.startsWith('/s') ? 1 : 0);
    await hand.type(words);
    await tap('Escape');

    return settled();
  };
  /** the line that is open, as a page from before the tools stayed on kept it: `to` is what its words belong to */
  const asOldDraft = (to) =>
    hand.js((given) => {
      const all = JSON.parse(localStorage.getItem('unsaved-parts'));

      for (const draft of Object.values(all)) Object.assign(draft.to, given);

      localStorage.setItem('unsaved-parts', JSON.stringify(all));
    }, to);
  const env = {
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
    // the kit names the first part's server
    VELLUM_URL:   url,
  };
  let server;
  const kill = () =>
    new Promise((resolve) => {
      server.on('exit', resolve);
      server.kill('SIGKILL');
    });
  const serve = async () => {
    server = await serveCanvas(env);
  };
  const close = async () => {
    hand.close?.();
    ab('close');
    if (server) await kill();
    rmSync(root, { force: true, recursive: true });
  };
  try {
    await serve();
    await call('', {
      ...(draw !== null && { draw }),
      name: 'map',
      repo: 'frame',
    });
    const made = await filed();
    /** the part with these words */
    const id = (words) =>
      Object.keys(made).find(
        (one) => made[ one ].text === words && !made[ one ].from,
      );
    ab('set', 'viewport', '1440', '900');

    return {
      ab,
      asOldDraft,
      call,
      check,
      close,
      edit,
      env,
      file,
      filed,
      hand,
      hisEdits,
      id,
      kill,
      look,
      made,
      open,
      rest,
      sayOnNew,
      serve,
      settled,
      tally,
      told,
      until,
      url,
    };
  } catch (error) {
    await close();
    throw error;
  }
};

export const DRAW = `box you: where you are now
circle ok: it goes well
text note: some words to be selected
board page own/a.dc.html
next
section shop: the shop
  box list: the list
  box cart: the cart
next
level store: the store
  box one: number one
  box two: number two
you -> ok
you -> list: a pick
cart -> one`;
export const near = (one, other, by = 2) =>
  one.every((value, index) => Math.abs(value - other[ index ]) <= by);
export const same = (before, now, but) =>
  Object.keys(before).filter(
    (id) =>
      !but.includes(id) &&
      JSON.stringify(before[ id ]) !== JSON.stringify(now[ id ]),
  );
export const middle = ([ x, y, w, h ]) => [ x + w / 2, y + h / 2 ];
/** where he takes hold of it */
export const holdOf = {
  edge:  ([ x, y, w ]) => [ x + w / 3, y + 1 ],
  // a picked one has a handle in the middle of its side
  low:   ([ x, y, w, h ]) => [ x + w / 4, y + h - 5 ],
  title: ([ x, y ]) => [ x + 40, y + 20 ],
};
