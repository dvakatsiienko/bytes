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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { markedId } from '../../layout/index.ts';
import type { CanvasEdit, CanvasPart } from '../../wire/index.ts';
import { isPlaced, placeOf, readMarked } from '../../wire/index.ts';
import { readCanvas } from './canvas-file.ts';
import { createCanvasStore } from './canvas-store.ts';

/** two writers on one drawing: what one may go over, and what an undo takes back */

let root = '';
let file = '';
let count = 0;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vellum-writers-'));
  file = join(root, 'repo/map.canvas.json');
  mkdirSync(join(root, 'repo'));
  write(
    '"a1": {"from":"b1","to":"b2","text":"asks"},',
    '"b1": {"at":[0,0],"size":[240,72],"text":"one"},',
    '"b2": {"at":[600,0],"size":[240,72],"text":"two"},',
    '"b3": {"at":[40,60],"in":"s2","size":[120,52],"text":"in it"},',
    '"s2": {"at":[0,300],"size":[400,200],"text":"a section"},',
    '"s3": {"at":[0,700],"level":true,"size":[240,72],"text":"a level"},',
  );
});
afterEach(() => rmSync(root, { recursive: true }));

const write = (...lines: string[]) =>
  writeFileSync(file, [ '{', ...lines, '"version": 2', '}', '' ].join('\n'));
const now = () => readFileSync(file, 'utf8');
const canvas = () => {
  const read = readCanvas(now());
  if (read.is !== 'good') throw new Error(read.is);

  return read.canvas;
};
const sizeOf = (id: string) => {
  const part = canvas().get(id);
  if (!isPlaced(part)) throw new Error(id);

  return part.size;
};
const mark = (id: string) => readMarked(markedId(canvas(), id));
type Asked<E = CanvasEdit> = E extends CanvasEdit
  ? Omit<E, 'by' | 'id'>
  : never;
const by = async (who: string | undefined, asked: Asked) => {
  count += 1;
  const id = `e${ count }`;
  const store = createCanvasStore({ dir: join(root, 'store'), file });

  return {
    id,
    ...(await store.edit({ ...asked, by: who, id } as CanvasEdit)),
  };
};
const say = (part: string, text: string, saw?: string): Asked => ({
  does: 'change',
  part,
  saw,
  set:  { text },
});
const undo: Asked = { does: 'undo' };
const redo: Asked = { does: 'redo' };

it('goes over nothing its writer has not seen, and says what stands there and the mark to send next', async () => {
  const seen = mark('b1').saw;
  await by('clio', say('b1', 'clio said', seen));
  const late = await by('codie', say('b1', 'codie said', seen));
  expect(late).toMatchObject({ is: 'refused' });
  expect('why' in late && late.why).toBe(
    `b1 was changed since, by clio. now it is ${ markedId(canvas(), 'b1') } at 0,0 size 240,72 "clio said"; with ${ markedId(canvas(), 'a1') } b1 → b2 "asks"`,
  );
  // another field is nobody's yet
  expect(
    await by('codie', {
      does: 'change',
      part: 'b1',
      saw:  seen,
      set:  { look: 'pill' },
    }),
  ).toMatchObject({ is: 'saved' });
  expect(canvas().get('b1')).toMatchObject({ look: 'pill', text: 'clio said' });
  // two that give no name can't be told apart, so the mark alone counts
  const both = mark('b2').saw;
  await by(undefined, say('b2', 'first', both));
  expect(await by(undefined, say('b2', 'second', both))).toMatchObject({
    is: 'refused',
  });
  // one with a name saw its own work
  await by('clio', say('b1', 'clio again', seen));
  expect(canvas().get('b1')?.text).toBe('clio again');
  // a mark of no state there was
  expect(await by('clio', say('b1', 'made up', 'zzzz'))).toMatchObject({
    is: 'refused',
  });
});

it('lands with no mark over its own words and over untouched ones alone', async () => {
  expect(await by('clio', say('b1', 'untouched'))).toMatchObject({
    is: 'saved',
  });
  expect(await by('clio', say('b1', 'own'))).toMatchObject({ is: 'saved' });

  for (const who of [ 'codie', undefined ]) {
    const why = await by(who, say('b1', 'theirs'));
    expect(why).toMatchObject({
      why: expect.stringContaining(markedId(canvas(), 'b1')) as string,
    });
  }
  await by('dima', say('b1', 'his'));
  expect(await by('clio', say('b1', 'over his'))).toMatchObject({
    why: expect.stringContaining('by dima') as string,
  });
  // his hand asks nobody
  await by('clio', say('b2', 'hers'));
  expect(await by('dima', say('b2', 'his'))).toMatchObject({ is: 'saved' });
  // but his words name the ones he saw: over others he is asked, over the same as his there is nothing to ask
  await by('clio', say('b2', 'hers anew', mark('b2').saw));
  expect(
    await by('dima', { ...say('b2', 'his too'), was: 'his' } as Asked),
  ).toMatchObject({
    is:  'refused',
    why: 'b2 was changed since: now it says «hers anew»',
  });
  // nor does a text he emptied take her words along
  expect(
    await by('dima', { does: 'delete', part: 'b2', was: 'his' }),
  ).toMatchObject({ is: 'refused' });
  // and they grow the part from the size it has by then, whoever gave it that
  const wide: Asked = {
    does: 'change',
    part: 'b2',
    saw:  mark('b2').saw,
    set:  { size: [ 600, 400 ] },
  };
  expect(await by('clio', wide)).toMatchObject({ is: 'saved' });
  expect(
    await by('dima', { ...say('b2', 'his too'), was: 'hers anew' } as Asked),
  ).toMatchObject({ is: 'saved' });
  expect(sizeOf('b2')).toEqual([ 600, 400 ]);
  // git brought other words, onto a part an edit knew and onto one that none did
  await by('clio', say('b3', 'before the checkout'));
  writeFileSync(
    file,
    now()
      .replace('before the checkout', 'by git')
      .replace('a section', 'by git too'),
  );

  for (const part of [ 'b3', 's2' ])
    expect(await by('clio', say(part, 'over git'))).toMatchObject({
      why: expect.stringContaining('by git or a hand') as string,
    });
  expect(now()).not.toContain('over');
});

it('moves nothing out of a section its writer did not see it in, and deletes nothing unseen in one', async () => {
  const [ box, section ] = [ mark('b1').saw, mark('s2').saw ];
  await by('dima', { at: [ 200, 60 ], does: 'move', in: 's2', part: 'b1' });
  expect(
    await by('clio', { at: [ 0, 0 ], does: 'move', part: 'b1', saw: box }),
  ).toMatchObject({ is: 'refused' });

  for (const saw of [ section, undefined ]) {
    const kept = await by('clio', { does: 'delete', part: 's2', saw });
    expect(kept).toMatchObject({
      why: expect.stringContaining(
        `, by dima. now it is ${ markedId(canvas(), 's2') }`,
      ) as string,
    });
    expect('why' in kept && kept.why).toContain(markedId(canvas(), 'b1'));
  }
  const { saw } = mark('s2');
  expect(await by('clio', { does: 'delete', part: 's2', saw })).toMatchObject({
    is: 'saved',
  });
  expect([ ...canvas().keys() ]).toEqual([ 'b2', 's3' ]);
  // an arrow somebody drew on it goes with it too
  const alone = mark('b2').saw;
  await by('codie', {
    does: 'add',
    kind: 'arrow',
    part: { from: 'b2', text: 'why?', to: 's3' },
  });
  expect(
    await by('clio', { does: 'delete', part: 'b2', saw: alone }),
  ).toMatchObject({ is: 'refused' });
});

it('digs over no words its writer has not seen', async () => {
  await by('clio', {
    does: 'dig',
    draw: 'box one: first\nbox two: second\none -> two: then',
    part: 's3',
  });
  const seen = mark('b4').saw;
  await by('dima', say('b4', 'his words'));
  const before = now();

  for (const name of [ 'b4', `b4~${ seen }` ])
    expect(
      await by('clio', {
        does: 'dig',
        draw: `box ${ name }: her words`,
        part: 's3',
      }),
    ).toMatchObject({ is: 'refused' });
  expect(
    await by('clio', { does: 'dig', draw: 'gone b4', part: 's3' }),
  ).toMatchObject({ is: 'refused' });
  expect(now()).toBe(before);
  // a dig beside it is nobody's business
  expect(
    await by('clio', { does: 'dig', draw: 'box three: third', part: 's3' }),
  ).toMatchObject({ is: 'saved' });
  expect(
    await by('clio', {
      does: 'dig',
      draw: `box ${ markedId(canvas(), 'b4') }: her words`,
      part: 's3',
    }),
  ).toMatchObject({ is: 'saved' });
  expect(canvas().get('b4')?.text).toBe('her words');
});

it.each<[string, Asked]>([
  [ 'an add', { does: 'add', kind: 'box', part: { text: 'new' } }],
  [
    'a change',
    { does: 'change', part: 'b1', set: { description: 'more', text: 'other' } },
  ],
  [ 'a level made plain', { does: 'change', part: 's3', set: { level: null } }],
  [ 'a move', { at: [ 200, 100 ], does: 'move', in: 's2', part: 'b1' }],
  [ 'a delete', { does: 'delete', part: 's2' }],
  [ 'a tidy', { does: 'tidy' }],
  [
    'a dig',
    {
      does: 'dig',
      draw: 'box one: first\nbox two: second\none -> two',
      part: 's3',
    },
  ],
  [ 'a free', { does: 'free', part: 'b1' }],
])(
  'takes back %s whole and does it again, whatever another did beside it',
  async (what, asked) => {
    if (what === 'a free')
      await by('clio', { at: [ 0, 0 ], does: 'move', part: 'b1' });
    const old = canvas();
    expect(await by('clio', asked)).toMatchObject({ is: 'saved' });
    const made = canvas();
    expect(made).not.toEqual(old);
    // the words of a part a tidy may have moved
    await by('codie', say('b2', 'beside it'));
    const withIt = (parts: typeof old) =>
      new Map(
        [ ...parts ].map(([ id, part ]) => [
          id,
          id === 'b2' ? { ...part, text: 'beside it' } : part,
        ]),
      );
    const sorted = (parts: typeof old) => new Map([ ...parts ].toSorted());

    for (const _turn of [ 1, 2 ]) {
      expect(await by('clio', undo)).toMatchObject({ is: 'saved' });
      expect(sorted(canvas())).toEqual(sorted(withIt(old)));
      expect(await by('clio', redo)).toMatchObject({ is: 'saved' });
      expect(sorted(canvas())).toEqual(sorted(withIt(made)));
    }
    expect(await by('clio', redo)).toMatchObject({ is: 'refused' });
    // by its id an undo is taken back too
    const back = await by('clio', undo);
    await by('codie', { does: 'undo', edit: back.id });
    expect(sorted(canvas())).toEqual(sorted(withIt(made)));
  },
);

it('takes back the own last one, tells once of one that somebody changed since, and goes past it', async () => {
  await by('clio', say('b1', 'her first'));
  await by('clio', { at: [ 640, 40 ], does: 'move', part: 'b2' });
  await by(undefined, {
    does: 'change',
    part: 's2',
    set:  { text: 'nameless' },
  });
  await by('dima', { at: [ 700, 40 ], does: 'move', part: 'b2' });
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('b2 was changed since') as string,
  });
  expect(now()).toBe(before);
  expect(await by('clio', undo)).toMatchObject({ is: 'saved', part: 'b1' });
  expect(canvas().get('b1')?.text).toBe('one');
  expect(canvas().get('b2')).toMatchObject({ at: [ 700, 40 ] });
  expect(await by('clio', undo)).toMatchObject({ is: 'refused' });
  // hers are told apart from his and from one that gave no name
  expect(await by(undefined, undo)).toMatchObject({ part: 's2' });
  expect(await by(undefined, undo)).toMatchObject({ is: 'refused' });
  expect(await by('dima', undo)).toMatchObject({ part: 'b2' });

  // a new edit ends what could be done again
  await by('clio', say('b3', 'her second'));
  expect(await by('clio', redo)).toMatchObject({ is: 'refused' });
  expect(canvas().get('b1')?.text).toBe('one');

  // the same numbers in another section are another place
  await by('clio', { at: [ 80, 80 ], does: 'move', part: 'b3' });
  await by('dima', { at: [ 80, 80 ], does: 'move', in: null, part: 'b3' });
  expect(await by('clio', undo)).toMatchObject({
    why: expect.stringContaining('b3 was changed since') as string,
  });
});

it('makes room when a level is a plain section again and holds more than before, and none when nothing came', async () => {
  const level = (is: true | null): Asked => ({
    does: 'change',
    part: 's2',
    set:  { level: is },
  });
  await by('clio', { at: [ 440, 300 ], does: 'move', part: 'b2' });
  const old = canvas();
  await by('dima', level(true));
  // the text of a small tile's neighbour changes no place
  await by('clio', say('b2', 'beside it'));
  await by('dima', undo);
  expect(canvas().get('s2')).toEqual(old.get('s2'));
  expect(canvas().get('b2')).toMatchObject({ at: [ 440, 300 ] });

  await by('dima', redo);
  await by('clio', {
    does: 'dig',
    draw: 'box one: first\nbox two: second\nbox three: third\none -> two\ntwo -> three',
    part: 's2',
  });
  // a place given by hand is never overruled, so it takes back nothing till that part is free
  const held = now();
  expect(await by('dima', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('move b2, or free it') as string,
  });
  expect(now()).toBe(held);
  await by('clio', { does: 'free', part: 'b2' });
  const filled = canvas();
  const seen = mark('b2').saw;
  expect(await by('dima', undo)).toMatchObject({ is: 'saved', part: 's2' });
  const [ wide, high ] = sizeOf('s2');

  for (const [ id, part ] of canvas()) {
    if (!isPlaced(part) || part.in !== 's2') continue;
    expect(part).toEqual(filled.get(id));
    expect(part.at[ 0 ] + part.size[ 0 ]).toBeLessThan(wide);
    expect(part.at[ 1 ] + part.size[ 1 ]).toBeLessThan(high);
  }
  const [ left ] = placeOf(canvas(), 'b2');
  expect(left).toBeGreaterThan(wide);
  // his undo only made room: that place is hers still
  const { placedByDima } = await createCanvasStore({
    dir: join(root, 'store'),
    file,
  }).read();
  expect(placedByDima).toEqual([]);
  // where it stands now is news to whoever saw it before
  expect(
    await by('codie', {
      at:   [ 1_600, 900 ],
      does: 'move',
      part: 'b2',
      saw:  seen,
    }),
  ).toMatchObject({ why: expect.stringContaining('by dima') as string });
  expect(
    await by('clio', { at: [ 1_600, 900 ], does: 'move', part: 'b2' }),
  ).toMatchObject({ why: expect.stringContaining('by dima') as string });

  const made = canvas();
  await by('dima', redo);
  expect(canvas()).toEqual(filled);
  await by('dima', undo);
  expect(canvas()).toEqual(made);
});

it('makes no room for what lay on a section before it was a level', async () => {
  await by('dima', { at: [ 360, 340 ], does: 'move', part: 'b2' });
  await by('dima', { at: [ 340, 100 ], does: 'move', part: 'b3' });
  const old = canvas();
  await by('clio', { does: 'change', part: 's2', set: { level: true } });
  // and what was only changed since came no nearer
  await by('dima', { does: 'change', part: 'b2', set: { look: 'card' } });
  await by('clio', undo);
  expect(canvas()).toEqual(
    new Map(old).set('b2', { ...old.get('b2'), look: 'card' } as CanvasPart),
  );
});

it('makes room for what came beside the small tile meanwhile', async () => {
  await by('dima', { does: 'change', part: 's2', set: { level: true } });
  await by('clio', { at: [ 280, 300 ], does: 'move', part: 'b2' });
  expect(await by('dima', undo)).toMatchObject({ is: 'refused' });
  await by('clio', { does: 'free', part: 'b2' });
  expect(await by('dima', undo)).toMatchObject({ is: 'saved' });
  expect(placeOf(canvas(), 'b2')[ 0 ]).toBeGreaterThan(sizeOf('s2')[ 0 ]);
});

it('gives no pin back once a tidy moved the part', async () => {
  await by('clio', { at: [ 640, 440 ], does: 'move', part: 'b2' });
  await by('clio', { does: 'free', part: 'b2' });
  await by('codie', { does: 'tidy' });
  expect(placeOf(canvas(), 'b2')).not.toEqual([ 640, 440 ]);
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('b2 was changed since') as string,
  });
  expect(now()).toBe(before);
});

it('knows which parts his hand put where they stand', async () => {
  const read = () =>
    createCanvasStore({ dir: join(root, 'store'), file }).read();
  const placed = async () => (await read()).placedByDima;
  const steps = async () => (await read()).steps;
  await by('clio', { at: [ 0, 80 ], does: 'move', part: 'b1' });
  // an agent's edit is none of his steps
  expect(await steps()).toEqual({ redo: false, undo: false });
  await by('dima', { at: [ 640, 0 ], does: 'move', part: 'b2' });
  await by('dima', { at: [ 80, 80 ], does: 'move', part: 'b3' });
  await by('clio', say('b2', 'reworded'));
  await by('clio', { does: 'tidy' });
  expect(await placed()).toEqual([ 'b2', 'b3' ]);
  // what is somebody else's place, or nobody's, is not his
  await by('clio', {
    at:   [ 680, 0 ],
    does: 'move',
    part: 'b2',
    saw:  mark('b2').saw,
  });
  await by('dima', undo);
  expect(await steps()).toEqual({ redo: true, undo: true });
  expect(await placed()).toEqual([]);
  await by('dima', redo);
  expect(await placed()).toEqual([ 'b3' ]);
  // a file of a newer vellum is told of in no line of the log
  const good = now();
  writeFileSync(
    file,
    good.replace('[80,80]', '[84,80]').replace('"version": 2', '"version": 4'),
  );
  expect(await placed()).toEqual([]);
  writeFileSync(file, good);
  expect(await placed()).toEqual([ 'b3' ]);
  writeFileSync(file, good.replace('[80,80]', '[84,80]'));
  expect(await placed()).toEqual([]);
});

it('gives a mark only for what its writer has read', async () => {
  const seen = mark('b1').saw;
  await by('dima', say('b1', 'his words'));
  const late = await by('clio', {
    at:   [ 40, 0 ],
    does: 'move',
    part: 'b1',
    saw:  seen,
  });
  expect(late).toMatchObject({
    now: expect.stringContaining('"his words"') as string,
  });
  expect(late).not.toHaveProperty('marks');
  const bare = await by('clio', { at: [ 80, 0 ], does: 'move', part: 'b1' });
  expect(bare).not.toHaveProperty('marks');
  expect(bare).not.toHaveProperty('now');
  expect(
    await by('clio', {
      at:   [ 0, 0 ],
      does: 'move',
      part: 'b1',
      saw:  mark('b1').saw,
    }),
  ).toMatchObject({ marks: { b1: markedId(canvas(), 'b1') } });
});

it('deletes no words of another in a section of its own, and takes its own last edits for seen', async () => {
  await by('dima', say('b1', 'his words'));
  await by('clio', {
    does: 'add',
    kind: 'section',
    part: { size: [ 400, 200 ], text: 'hers' },
  });
  await by('clio', { does: 'move', in: 's4', part: 'b1' });
  expect(await by('clio', { does: 'delete', part: 's4' })).toMatchObject({
    why: expect.stringContaining('"his words"') as string,
  });
  const { saw } = mark('s4');
  await by('clio', { does: 'change', part: 'b1', set: { look: 'pill' } });
  expect(await by('clio', { does: 'delete', part: 's4', saw })).toMatchObject({
    is: 'saved',
  });
});

it('leaves words with whoever wrote them, when an undo brings them back or a layout moves them', async () => {
  await by('dima', say('b1', 'his'));
  const over = await by('codie', say('b1', 'codie', mark('b1').saw));
  await by('clio', { does: 'undo', edit: over.id });
  expect(await by('clio', say('b1', 'over his'))).toMatchObject({
    why: expect.stringContaining('by dima') as string,
  });
  // what makes room for a level that stays open moves what he placed
  await by('dima', { at: [ 300, 700 ], does: 'move', part: 'b2' });
  await by('clio', { does: 'change', part: 's3', set: { level: null } });
  const pushed = canvas().get('b2');
  expect(
    await by('clio', { at: [ 600, 900 ], does: 'move', part: 'b2' }),
  ).toMatchObject({ is: 'refused' });
  expect(canvas().get('b2')).toEqual(pushed);

  // a place another's tidy gave it is not one its writer saw
  await by('codie', { does: 'tidy' });
  expect(
    await by('clio', { at: [ 0, 900 ], does: 'move', part: 's2' }),
  ).toMatchObject({
    why: expect.stringContaining('by codie') as string,
  });

  // the same words said again are that one's
  await by('clio', say('s2', 'two'));
  await by('codie', say('s2', 'three', mark('s2').saw));
  await by('codie', say('s2', 'two'));
  expect(await by('clio', undo)).toMatchObject({ is: 'refused' });
});

it('lets a part go by a dig once its arrows were read, and says what to do with a changed arrow', async () => {
  await by('clio', {
    does: 'dig',
    draw: 'box one: first\nbox two: second\none -> two: then',
    part: 's3',
  });
  await by('dima', say('a2', 'his arrow'));
  expect(
    await by('clio', { does: 'dig', draw: 'b4 -> b5: hers', part: 's3' }),
  ).toMatchObject({
    why: expect.stringContaining('by a command of its own') as string,
  });
  expect(
    await by('clio', { does: 'dig', draw: 'gone b4', part: 's3' }),
  ).toMatchObject({
    why: expect.stringContaining('"his arrow"') as string,
  });
  expect(
    await by('clio', {
      does: 'dig',
      draw: `gone ${ markedId(canvas(), 'b4') }`,
      part: 's3',
    }),
  ).toMatchObject({ is: 'saved' });
});

it('leaves no arrow from a part to itself, and takes back a change of one that had lost its end', async () => {
  await by('clio', { does: 'change', part: 'a1', set: { from: 'b3' } });
  await by('codie', {
    does: 'change',
    part: 'a1',
    set:  { to: 'b1' },
    saw:  mark('a1').saw,
  });
  expect(await by('clio', undo)).toMatchObject({
    why: expect.stringContaining('from b1 to itself') as string,
  });
  writeFileSync(file, now().replace('"to":"b1"', '"to":"b9"'));
  const { saw } = mark('a1');
  await by('dima', { does: 'change', part: 'a1', saw, set: { text: 'other' } });
  expect(await by('dima', undo)).toMatchObject({ is: 'saved' });
  expect(canvas().get('a1')).toMatchObject({ text: 'asks', to: 'b9' });
  // a delete done again, taken back by its id
  await by('dima', { does: 'delete', part: 'b3' });
  await by('dima', undo);
  const again = await by('dima', redo);
  expect(await by('dima', { does: 'undo', edit: again.id })).toMatchObject({
    is: 'saved',
  });
});

/** git or a hand changes the file, and the server looks at it */
const past = async (from: string, to: string) => {
  const store = createCanvasStore({ dir: join(root, 'store'), file });
  await store.read();
  expect(now()).toContain(from);
  writeFileSync(file, now().replace(from, to));
  await store.read();
};
const refusedFor = (who: string) => ({
  is:  'refused',
  why: expect.stringContaining(`changed since, by ${ who }`) as string,
});

it('takes a mark of a section for what was in it then, and for nothing that came in unread', async () => {
  const { saw } = mark('s2');
  await by('dima', say('b1', 'his words'));
  await by('clio', { does: 'move', in: 's2', part: 'b1' });

  for (const mine of [ saw, undefined ])
    expect(
      await by('clio', { does: 'delete', part: 's2', saw: mine }),
    ).toMatchObject(refusedFor('dima'));
  await by('clio', undo);
  // the same by an undo that brings his words back in
  await by('dima', say('b3', 'his too'));
  const gone = await by('codie', {
    does: 'delete',
    part: 'b3',
    saw:  mark('b3').saw,
  });
  const empty = mark('s2').saw;
  await by('clio', { does: 'undo', edit: gone.id });
  expect(
    await by('clio', { does: 'delete', part: 's2', saw: empty }),
  ).toMatchObject(refusedFor('dima'));
  // what she put in herself she knows
  const full = mark('s2').saw;
  await by('clio', {
    does: 'add',
    kind: 'box',
    part: { in: 's2', text: 'hers' },
  });
  expect(
    await by('clio', { does: 'delete', part: 's2', saw: full }),
  ).toMatchObject({ is: 'saved' });
});

it('deletes nothing that git or a hand worded or put in since', async () => {
  const { saw } = mark('s2');
  await by('clio', { does: 'change', part: 'b3', set: { look: 'pill' } });
  await past('in it', 'words of git');
  expect(await by('clio', { does: 'delete', part: 's2', saw })).toMatchObject(
    refusedFor('git or a hand'),
  );
  await past(
    '"s3":',
    '"b8": {"at":[600,200],"in":"s3","size":[120,52],"text":"of git"},\n"s3":',
  );
  expect(await by('clio', { does: 'delete', part: 's3' })).toMatchObject(
    refusedFor('git or a hand'),
  );
  // whoever knows its id has seen it since
  expect(
    await by('clio', { at: [ 640, 240 ], does: 'move', part: 'b8' }),
  ).toMatchObject({ is: 'saved' });
  // a delete of another that was undone makes it no more known
  await by('codie', { does: 'delete', part: 'b8', saw: mark('b8').saw });
  await by('codie', undo);
  expect(await by('clio', { does: 'delete', part: 's3' })).toMatchObject(
    refusedFor('git or a hand'),
  );
  expect(
    await by('clio', { does: 'delete', part: 's3', saw: mark('s3').saw }),
  ).toMatchObject({ is: 'saved' });
});

it('knows the words of git after an edit on them was undone', async () => {
  await past('two', 'words of git');
  await by('codie', say('b2', 'over them', mark('b2').saw));
  await by('codie', undo);
  expect(await by('clio', say('b2', 'bare'))).toMatchObject(
    refusedFor('git or a hand'),
  );
  // also when the edit that was undone had put the older words back
  await by('codie', say('b2', 'two', mark('b2').saw));
  await by('codie', undo);
  expect(await by('clio', say('b2', 'bare'))).toMatchObject(
    refusedFor('git or a hand'),
  );
  // and after an edit of another field, on words an edit had known
  await by('clio', say('b1', 'hers'));
  await past('hers', 'git again');
  await by('codie', { does: 'change', part: 'b1', set: { look: 'pill' } });
  expect(await by('clio', say('b1', 'bare'))).toMatchObject(
    refusedFor('git or a hand'),
  );
});

it('refuses a mark once the words are others than it stood for, also when they are older ones', async () => {
  await by('dima', say('b2', 'his'));
  const { saw } = mark('b2');
  await by('dima', undo);
  expect(await by('clio', say('b2', 'hers', saw))).toMatchObject(
    refusedFor('dima'),
  );
  await by('clio', say('b1', 'her first'));
  await by('dima', say('b1', 'his'));
  const his = mark('b1').saw;
  await by('dima', undo);
  expect(await by('clio', say('b1', 'her second', his))).toMatchObject(
    refusedFor('dima'),
  );
  expect(canvas().get('b1')?.text).toBe('her first');
});

it('counts the words of an arrow in the mark of the part it goes with', async () => {
  const { saw } = mark('b1');
  await by('dima', say('a1', 'answers'));
  expect(await by('clio', { does: 'delete', part: 'b1', saw })).toMatchObject({
    is: 'refused',
  });
});

it('means an edit again that was undone and redone after an undo of it was refused', async () => {
  await by('clio', say('b1', 'her first'));
  const second = await by('clio', say('b2', 'her second'));
  await by('codie', say('b2', 'codie', mark('b2').saw));
  expect(await by('clio', undo)).toMatchObject({ is: 'refused' });
  await by('codie', undo);
  await by('clio', { does: 'undo', edit: second.id });
  await by('clio', redo);
  expect(await by('clio', undo)).toMatchObject({ is: 'saved', part: 'b2' });
  expect(canvas().get('b1')?.text).toBe('her first');
});

it('says an undo was refused after a death in the middle of writing that down', async () => {
  await by('clio', say('b1', 'hers'));
  await by('codie', say('b1', 'codie', mark('b1').saw));
  const { id } = await by('clio', undo);
  const dir = join(root, 'store');
  const log = join(
    dir,
    readdirSync(dir).find((name) => name.endsWith('.jsonl')) ?? '',
  );
  const lines = readFileSync(log, 'utf8').trimEnd().split('\n');
  writeFileSync(
    log,
    `${ lines.slice(0, -1).join('\n') }\n${ lines.at(-1)?.slice(0, 30) }`,
  );
  const again = await createCanvasStore({ dir, file }).edit({
    by:   'clio',
    does: 'undo',
    id,
  });
  expect(again).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('b1 was changed since') as string,
  });
  expect(canvas().get('b1')?.text).toBe('codie');
});

it('takes the newest of two marks a parts file has for one part', async () => {
  await by('clio', {
    does: 'dig',
    draw: 'box one: first\nbox two: second',
    part: 's3',
  });
  const old = mark('b4').saw;
  await by('dima', say('b4', 'his words'));
  const dig = (saw: string | undefined): Asked => ({
    does: 'dig',
    draw: `box b4~${ saw }: hers\nb4~${ old } -> b5`,
    part: 's3',
  });
  expect(await by('clio', dig(old))).toMatchObject(refusedFor('dima'));
  expect(await by('clio', dig(mark('b4').saw))).toMatchObject({ is: 'saved' });
});

it('takes no edit of ours for the work of a hand, when a death kept it from being written down', async () => {
  const dir = join(root, 'store');
  const died = createCanvasStore({
    dir,
    file,
    onStep: (step) => {
      if (step === 'after the swap') throw new Error('died');
    },
  });
  await died.read();
  await expect(
    died.edit({ ...say('b1', 'hers'), by: 'clio', id: 'late' } as CanvasEdit),
  ).rejects.toThrow('died');
  await createCanvasStore({ dir, file }).start();
  expect(await by('clio', say('b1', 'hers again'))).toMatchObject({
    is: 'saved',
  });
  await past('two', 'words of git');
  expect(await by('clio', undo)).toMatchObject({ is: 'saved', part: 'b1' });
  expect(await by('clio', undo)).toMatchObject({ is: 'saved', part: 'b1' });
  expect(canvas().get('b1')?.text).toBe('one');
});

it('counts a drawing somebody gave back as the work of a hand, and one that changed a moment ago', async () => {
  const store = createCanvasStore({ dir: join(root, 'store'), file });
  await past('one', 'words of git');
  await by('clio', say('b2', 'hers'));
  const [ kept ] = await store.versions();
  await store.giveBack(kept?.name ?? '');
  expect(canvas().get('b2')?.text).toBe('two');
  expect(await by('clio', say('b2', 'bare'))).toMatchObject(
    refusedFor('git or a hand'),
  );
  writeFileSync(file, now().replace('a level', 'this moment'));
  expect(await by('clio', say('s3', 'bare'))).toMatchObject(
    refusedFor('git or a hand'),
  );
});

const store = () => createCanvasStore({ dir: join(root, 'store'), file });
/** git or a hand writes the file, and somebody looks */
const git = async (text: string) => {
  writeFileSync(file, text);
  await store().read();
};

it('refuses a bare edit over words a give-back brought, also when the file was broken', async () => {
  await by('dima', say('b1', 'his one'));
  await git(now().replace('"two"', '"two by git"'));
  await by('dima', say('b1', 'his two'));
  await by('clio', say('b1', 'clio said', mark('b1').saw));

  for (const before of [ '<<<<<<< HEAD', '' ]) {
    await git(before);
    expect(await store().giveBack('1')).toMatchObject({ parts: 6 });
    expect(now()).toContain('his one');
    expect(await by('clio', say('b1', 'over it'))).toMatchObject({
      is:  'refused',
      why: expect.stringContaining('git or a hand'),
    });
    await by('clio', say('b1', 'clio said', mark('b1').saw));
  }
});

it('counts what a give-back changes as the work of a hand, also when an older build kept that drawing and noted nothing', async () => {
  await store().read();
  await git(now().replace('"two"', '"two by git"'));
  await git(now().replace('"two by git"', '"two again"'));
  rmSync(join(root, 'store/edits.jsonl'));
  await store().giveBack('2');
  expect(now()).toContain('two by git');
  expect(await by('clio', say('b2', 'over it'))).toMatchObject({
    is: 'refused',
  });
});

it('refuses a bare edit over an older state of a part an edit took away, once git brings it back', async () => {
  await by('dima', say('b1', 'his one'));
  await git(now().replace('"two"', '"two by git"'));
  const older = now();
  await git(older.replace('"two by git"', '"two again"'));
  await by('dima', say('b1', 'his two'));
  await by('clio', say('b1', 'clio said', mark('b1').saw));
  const gone = await by('clio', {
    does: 'delete',
    part: 'b1',
    saw:  mark('b1').saw,
  });
  expect(gone).toMatchObject({ is: 'saved' });
  await git(older);
  expect(await by('clio', say('b1', 'over it'))).toMatchObject({
    is: 'refused',
  });
});

it('leaves words with their writer when a branch goes and comes back', async () => {
  const drawn = now();
  await by('clio', say('b1', 'clio said'));
  const hers = now();
  await git(drawn);
  expect(await by('codie', say('b1', 'over it'))).toMatchObject({
    is: 'refused',
  });
  await git(hers);
  expect(await by('codie', say('b1', 'over it'))).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('by clio'),
  });
  expect(await by('clio', say('b1', 'and more'))).toMatchObject({
    is: 'saved',
  });

  // and with no look between the branch and the edit
  await by('clio', say('b1', 'hers again', mark('b1').saw));
  const again = now();
  await git(again.replace('hers again', 'git said'));
  writeFileSync(file, again);
  expect(await by('clio', say('b1', 'and more'))).toMatchObject({
    is: 'saved',
  });
});

it('takes a part of git for untouched when it is back as it came, after an edit took it away', async () => {
  await store().read();
  const added = now().replace(
    '"s2":',
    '"b9": {"at":[900,0],"size":[120,52],"text":"by git"},\n"s2":',
  );
  await git(added);
  expect(
    await by('clio', { does: 'delete', part: 'b9', saw: mark('b9').saw }),
  ).toMatchObject({ is: 'saved' });
  await git(added);
  expect(await by('codie', say('b9', 'mine now'))).toMatchObject({
    is: 'saved',
  });
});

it('takes a part of git for untouched when a death had its line written twice', async () => {
  await by('clio', say('b2', 'a first look'));
  const last = readFileSync(join(root, 'store/last.canvas.json'), 'utf8');
  await git(
    now().replace(
      '"s2":',
      '"b9": {"at":[900,0],"size":[120,52],"text":"by git"},\n"s2":',
    ),
  );
  // the line was there, the drawing it is about was not the last one yet
  writeFileSync(join(root, 'store/last.canvas.json'), last);
  await store().read();
  expect(
    readFileSync(join(root, 'store/edits.jsonl'), 'utf8').match(
      /past vellum/gu,
    ),
  ).toHaveLength(2);
  expect(await by('clio', say('b9', 'mine now'))).toMatchObject({
    is: 'saved',
  });
});

it('takes nothing for new that a branch took away and brought back', async () => {
  const drawn = now();
  await by('clio', say('b1', 'clio said'));
  const whole = now();
  await git(drawn.replace(/"b3".*\n/u, ''));
  await git(whole);
  expect(await by('clio', { does: 'delete', part: 's2' })).toMatchObject({
    is: 'saved',
  });
});

it('keeps the first words of an added part from a bare edit and a bare delete, once git brings them back over later ones', async () => {
  await by('codie', {
    does: 'add',
    kind: 'box',
    part: { at: [ 900, 0 ], size: [ 120, 52 ], text: 'first' },
  });
  const first = now();
  await by('codie', say('b4', 'second'));
  await git(first);

  for (const asked of [
    say('b4', 'over it'),
    { does: 'delete', part: 'b4' } as Asked,
  ])
    expect(await by('clio', asked)).toMatchObject({ is: 'refused' });
  expect(await by('codie', say('b4', 'third'))).toMatchObject({ is: 'saved' });
});

it('lets a writer move a part again and again once it has seen where a hand put it', async () => {
  await store().read();
  const moves = async (part: string, from: string) => {
    await git(now().replace(from, from.replace('0', '4')));
    const move = (x: number, saw?: string): Asked => ({
      at:   [ x, 80 ],
      does: 'move',
      part,
      saw,
    });
    expect(await by('clio', move(60))).toMatchObject({ is: 'refused' });
    await by('clio', move(80, mark(part).saw));

    for (const x of [ 100, 120 ])
      expect(await by('clio', move(x))).toMatchObject({ is: 'saved' });
    const hers = now();
    await git(hers.replace('[120,80]', '[160,80]'));
    await git(hers);
    expect(await by('clio', move(140))).toMatchObject({ is: 'saved' });
  };
  await moves('b3', '[40,60]');
  await moves('b2', '[600,0]');
});

it('lets no agent move an end of an arrow that dima moved meanwhile, by its place alone too', async () => {
  const seen = mark('a1');
  await by('dima', { does: 'change', part: 'a1', set: { toAt: 'left 30' } });
  const end = (set: { from?: string; to?: string }): Asked => ({
    does: 'change',
    part: 'a1',
    saw:  seen.saw,
    set,
  });
  expect(await by('clio', end({ to: 'b3' }))).toMatchObject({
    is:  'refused',
    why: expect.stringMatching(
      /^a1 was changed since, by dima\. now it is a1~\w+ b1 → b2\.left30/u,
    ) as string,
  });
  // the other end is nobody's, and his place stands
  expect(await by('clio', end({ from: 's2' }))).toMatchObject({ is: 'saved' });
  expect(canvas().get('a1')).toMatchObject({
    from: 's2',
    to:   'b2',
    toAt: 'left 30',
  });
});

it('takes back no end of an arrow whose place dima gave since', async () => {
  const { id } = await by('clio', {
    does: 'change',
    part: 'a1',
    set:  { to: 'b3' },
  });
  await by('dima', { does: 'change', part: 'a1', set: { toAt: 'left 30' } });
  expect(await by('clio', { does: 'undo', edit: id })).toMatchObject({
    is: 'refused',
  });
  expect(canvas().get('a1')).toMatchObject({ to: 'b3', toAt: 'left 30' });
});

describe('what dima drew, for the agent he calls', () => {
  const told = async (from?: string | readonly string[]) =>
    createCanvasStore({ dir: join(root, 'store'), file }).drawnByHim({ from });
  const saysOf = async (from?: string) =>
    (await told(from)).lines.map(({ says }) =>
      says.replaceAll(/~\w+/gu, '').replace(/ at .*? size \S+/u, ''),
    );
  const box = (text: string): Asked => ({
    does: 'add',
    kind: 'box',
    part: { text },
  });
  const his = (asked: Asked) => by('dima', asked);

  it('tells each part once as it stands now, and none that he drew and threw away or took back', async () => {
    await his(box('first'));
    await his(box('second'));
    await his(box('third'));
    await his(undo);
    await his({ does: 'delete', part: 'b5' });
    await his(say('b1', 'he said'));
    await his({ at: [ 40, 0 ], does: 'move', part: 'b1' });
    await by('clio', say('b2', 'an agent said', mark('b2').saw));
    await by('clio', say('b4', 'and here', mark('b4').saw));
    expect(await saysOf()).toEqual([
      'new: b4 "and here"',
      'reworded, moved: b1 pinned "he said"',
    ]);
  });

  it('tells only what came since the last call, and nothing once he put it back', async () => {
    const { id } = await his(say('b1', 'he said'));
    expect(await told(id)).toMatchObject({ lines: [], parts: 0 });
    // the last call was on another drawing that had this name meanwhile
    expect(await told([ id, 'of-another' ])).toMatchObject({
      from:  id,
      parts: 0,
    });
    await his({ at: [ 40, 0 ], does: 'move', part: 'b2' });
    expect((await told(id)).parts).toBe(1);
    await his({ at: [ 600, 0 ], does: 'move', part: 'b2' });
    expect((await told(id)).parts).toBe(0);
    await his({ does: 'delete', part: 'b2' });
    await his(undo);
    expect((await told(id)).parts).toBe(0);
    await his(redo);
    expect(await saysOf(id)).toEqual([ 'gone: b2 "two"', 'gone: a1 "asks"' ]);
  });

  it('counts nothing for what stands in a section he sizes by its left side, nor each part of one he threw away', async () => {
    const { id } = await his({
      does: 'resize',
      part: 's2',
      side: 'w',
      size: [ 500, 200 ],
    });
    expect(await saysOf()).toEqual([
      'moved, made another size: s2 pinned "a section"',
    ]);
    await his({ does: 'delete', part: 's2' });
    expect(await saysOf(id)).toEqual([ 'gone: s2 "a section"' ]);
  });
});

it.each<[string, Asked[]]>([
  [
    'on the very spot where a layout put it',
    [{ at: [ 0, 0 ], does: 'move', part: 'b2' }],
  ],
  [
    'by a new size alone',
    [{ does: 'resize', part: 'b2', side: 'se', size: [ 280, 120 ] }],
  ],
  [
    'in a section that a layout moved',
    [{ at: [ 48, 64 ], does: 'move', in: 's2', part: 'b3' }],
  ],
])('takes no part away that he put there since: %s', async (_what, his) => {
  // as large as a layout makes them, so it gives each a place and nothing more
  write(
    '"b1": {"at":[0,0],"size":[120,52],"text":"one"},',
    '"b2": {"at":[600,0],"size":[120,52],"text":"two"},',
    '"b3": {"at":[36,56],"in":"s2","size":[120,52],"text":"in it"},',
    '"s2": {"at":[0,300],"size":[192,144],"text":"a section"},',
  );
  const { id } = await by('clio', { does: 'tidy' });
  const laid = canvas();
  const spot = laid.get('b2');

  for (const asked of his)
    expect(
      await by('dima', {
        ...asked,
        ...('at' in asked && asked.part === 'b2' && isPlaced(spot)
          ? { at: spot.at }
          : {}),
      } as Asked),
    ).toMatchObject({ is: 'saved' });
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining(' was changed since') as string,
  });
  expect(now()).toBe(before);

  // with his own taken back hers can go too
  await by('dima', undo);
  expect(await by('clio', { does: 'undo', edit: id })).toMatchObject({
    is: 'saved',
  });
});

it.each<[string, Asked, string]>([
  [
    'added',
    { does: 'add', kind: 'box', part: { in: 's1', text: 'first box of it' } },
    'b2',
  ],
  [ 'moved in', { does: 'move', in: 's1', part: 'b1' }, 'b1' ],
])(
  'puts no part again into a section that he made too small for it: %s',
  async (_how, hers, part) => {
    write(
      '"b1": {"at":[600,0],"size":[160,52],"text":"one"},',
      '"s1": {"at":[0,0],"size":[80,60],"text":"s"},',
    );
    expect(await by('clio', hers)).toMatchObject({ is: 'saved' });
    const his = await by('dima', {
      does: 'add',
      kind: 'box',
      part: { at: [ 180, 60 ], in: 's1', size: [ 80, 40 ], text: 'x' },
    });
    expect(await by('clio', undo)).toMatchObject({ is: 'saved' });
    await by('dima', {
      does: 'delete',
      part: 'part' in his ? (his.part ?? '') : '',
    });
    await by('dima', {
      does: 'resize',
      part: 's1',
      side: 'se',
      size: [ 80, 60 ],
    });
    expect(await by('clio', redo)).toMatchObject({
      is:  'refused',
      why: expect.stringContaining(
        `s1 is too small for ${ part } since`,
      ) as string,
    });
  },
);

describe("an agent's undo beside what dima placed", () => {
  const drawing = (b2: string) => [
    '"b1": {"at":[0,0],"size":[120,52],"text":"one"},',
    `"b2": {"at":${ b2 },"size":[120,52],"text":"two"},`,
    '"b3": {"at":[36,56],"in":"s2","size":[120,52],"text":"in it"},',
    '"s2": {"at":[0,300],"size":[192,144],"text":"a section"},',
  ];
  const hisMove: Asked = { at: [ 48, 64 ], does: 'move', in: 's2', part: 'b3' };
  const saved = async (who: string, asked: Asked) => {
    const said = await by(who, asked);
    expect(said).toMatchObject({ is: 'saved' });

    return said.id;
  };

  it('goes once git put back all that it had changed', async () => {
    write(...drawing('[600,0]'));
    await saved('clio', { does: 'tidy' });
    const tidied = now();
    write(...drawing('[600,0]'));
    const store = createCanvasStore({ dir: join(root, 'store'), file });
    await store.read();
    writeFileSync(file, tidied);
    await store.read();
    await saved('clio', undo);
  });

  it('counts a place that he gave again by a redo, and none that he freed', async () => {
    write(...drawing('[600,0]'));
    await saved('dima', hisMove);
    await saved('dima', undo);
    const tidy = await saved('clio', { does: 'tidy' });
    await saved('dima', redo);
    expect(await by('clio', undo)).toMatchObject({
      is:  'refused',
      why: expect.stringContaining('b3 was changed since') as string,
    });
    await saved('dima', undo);
    const { at } = canvas().get('b2') as { at: [number, number] };
    await saved('dima', { at, does: 'move', part: 'b2' });
    await saved('dima', { does: 'free', part: 'b2' });
    await saved('clio', { does: 'undo', edit: tidy });
  });

  it('leaves the pin on a part that he put elsewhere', async () => {
    write(...drawing('[600,0]'));
    await saved('clio', { at: [ 600, 0 ], does: 'move', part: 'b2' });
    await saved('dima', { at: [ 700, 40 ], does: 'move', part: 'b2' });
    const before = now();
    expect(await by('clio', undo)).toMatchObject({ is: 'refused' });
    expect(now()).toBe(before);
  });
});
