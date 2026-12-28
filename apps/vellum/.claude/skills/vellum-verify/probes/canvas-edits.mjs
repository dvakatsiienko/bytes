/**
 * What dima changes on a drawing: `node canvas-edits.mjs <port>`. A move of his with the server away, over a file that is
 * broken, and of a part that is gone. All in its own temp folder. Exit 1 on a miss.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked, openRoom } from './canvas-room.mjs';

const { port } = asked('canvas-edits');
const {
  ab,
  call,
  check,
  close,
  fileOf,
  js,
  kill,
  pressButton,
  rest,
  root,
  serve,
  tally,
  until,
  url,
} = await openRoom('edits', port);
const file = fileOf('map');
const partsNow = async () => (await call('/map')).parts;
/** a press as another tab of his leaves it in the browser */
const presses = (id, body) =>
  js(
    (name, edit) => {
      const place = `${ String(Date.now()).padStart(15, '0') }-${ name }`;
      const key = `unsent-press/${ place }`;
      const text = JSON.stringify({
        at:   new Date().toISOString(),
        body: { ...edit, by: 'dima', id: name },
        call: 'edit',
        id:   name,
        job:  'canvas/map',
        place,
        says: `move ${ edit.part }`,
      });
      localStorage.setItem(key, text);
      dispatchEvent(new StorageEvent('storage', { key, newValue: text }));
    },
    id,
    body,
  );
const seen = () =>
  js(() => ({
    marked: [ ...document.querySelectorAll('[data-not-saved]') ].map(
      (one) => one.closest('[data-id]').dataset.id,
    ),
    places: Object.fromEntries(
      [ ...document.querySelectorAll('.react-flow__node') ].map((node) => [
        node.dataset.id,
        /translate\((?<at>[^)]+)\)/u
          .exec(node.style.transform)
          ?.groups.at.replaceAll('px', ''),
      ]),
    ),
    says:   document.querySelector('[data-notices]')?.innerText ?? '',
    unsent: Object.keys(localStorage).filter((key) =>
      key.startsWith('unsent-press/'),
    ).length,
  }));
const isAt = (id, at) => (now) => now.places[ id ]?.replace(' ', '') === at;

try {
  await serve();
  await call('', {
    draw: 'box you\nbox log: the log\nyou -> log',
    name: 'map',
    repo: 'frame',
  });
  ab('set', 'viewport', '1440', '900');
  ab('open', `${ url }/canvas/map`);
  await until(seen, ({ places }) => Object.keys(places).length === 2);

  await kill();
  await rest(300);
  presses('away-1', { at: [ 400, 400 ], does: 'move', part: 'b1' });
  const away = await until(
    seen,
    (now) => isAt('b1', '400,400')(now) && now.marked.length > 0,
  );
  check(
    'with the server away his part stands where he put it, marked not saved, and the page says so',
    isAt('b1', '400,400')(away) &&
      away.marked.join() === 'b1' &&
      away.says.includes('your last change is not saved yet'),
    away,
  );
  // somebody else had it meanwhile
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(
      /("b1".*?"at":\s*)\[[^\]]*\]/su,
      '$1[40,600]',
    ),
  );
  const isOther = readFileSync(file, 'utf8').includes('40,600');
  await serve();
  const back = await until(
    seen,
    ({ marked, unsent }) => marked.length === 0 && unsent === 0,
  );
  const landed = await partsNow();
  const log = readdirSync(join(root, 'data'), { recursive: true }).find((one) =>
    one.endsWith('edits.jsonl'),
  );
  const lines = readFileSync(join(root, 'data', log), 'utf8').split('\n');
  check(
    'the server is back: his place stands over the other one, once in the file, and nothing is marked',
    isOther &&
      isAt('b1', '400,400')(back) &&
      back.marked.length === 0 &&
      landed.b1.at.join() === '400,400' &&
      landed.b1.pin === true &&
      lines.filter(
        (line) => line.includes('"changes"') && line.includes('away-1'),
      ).length === 1,
    back,
    landed.b1,
    lines,
  );

  const good = readFileSync(file, 'utf8');
  writeFileSync(file, `${ good }<<<<<<<`);
  presses('broken-1', { at: [ 80, 80 ], does: 'move', part: 'b1' });
  const broken = await until(
    seen,
    (now) => isAt('b1', '80,80')(now) && now.marked.length > 0,
  );
  writeFileSync(file, good);
  const mended = await until(seen, ({ unsent }) => unsent === 0);
  check(
    'over a broken file his part stands where he put it, marked; mended, it lands',
    isAt('b1', '80,80')(broken) &&
      broken.marked.join() === 'b1' &&
      mended.marked.length === 0 &&
      (await partsNow()).b1.at.join() === '80,80',
    broken,
    mended,
  );

  await call('/map/edit', {
    by:   'clio',
    does: 'delete',
    id:   'gone-0',
    part: 'b2',
  });
  presses('gone-1', { at: [ 80, 480 ], does: 'move', part: 'b2' });
  const gone = await until(
    seen,
    ({ places, says }) => !('b2' in places) && says.includes('there is no b2'),
  );
  await pressButton('ok');
  const closed = await until(seen, ({ unsent }) => unsent === 0);
  check(
    'a part that is gone: the page says so, his move ends, and «ok» closes the line',
    gone.says.includes('not done: move b2') &&
      gone.marked.length === 0 &&
      !('b2' in gone.places) &&
      closed.says === '' &&
      closed.unsent === 0,
    gone,
    closed,
  );
} finally {
  await close();
}
tally('canvas-edits');
