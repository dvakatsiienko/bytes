import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BlueprintEdit } from '../../wire/index.ts';
import { createBlueprintStore } from './blueprint-store.ts';
import { createHolds } from './holds.ts';

let root = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vellum-holds-'));
  mkdirSync(join(root, 'repo'));
  writeFileSync(join(root, 'repo/map.blueprint.json'), DRAWING);
});
const DRAWING = `{
"a1": {"from":"b1","to":"b2"},
"b1": {"at":[0,0],"size":[240,72],"text":"one"},
"b2": {"at":[16,48],"in":"s2","size":[120,52],"text":"two"},
"b3": {"at":[16,120],"in":"s2","size":[120,52],"text":"three"},
"s1": {"at":[400,0],"size":[600,600],"text":"outer"},
"s2": {"at":[16,48],"in":"s1","size":[400,400],"text":"inner"},
"version": 1
}
`;
const open = () =>
  createBlueprintStore({
    dir:  join(root, 'store'),
    file: join(root, 'repo/map.blueprint.json'),
  });
const asks: Record<string, BlueprintEdit> = {
  'a delete of a section round it': { does: 'delete', id: 'x', part: 's1' },
  'a delete of its arrow':          { does: 'delete', id: 'x', part: 'a1' },
  'a move of it':                   {
    at:   [ 200, 48 ],
    does: 'move',
    id:   'x',
    part: 'b2',
  },
  'a move of what stands beside it': {
    at:   [ 200, 120 ],
    does: 'move',
    id:   'x',
    part: 'b3',
  },
  'a tidy that would move it': { does: 'tidy', id: 'x' },
  'other words for it':        {
    does: 'change',
    id:   'x',
    part: 'b2',
    set:  { text: 'new' },
  },
  'other words for the section round it': {
    does: 'change',
    id:   'x',
    part: 's2',
    set:  { text: 'new' },
  },
  'a new part beside it': {
    does: 'add',
    id:   'x',
    kind: 'box',
    part: { in: 's2', text: 'new' },
  },
  'a mark of no state there was': {
    does: 'change',
    id:   'x',
    part: 'b2',
    saw:  'zzzz',
    set:  { text: 'new' },
  },
};

it.each([
  [ 'a move of it', 'not now' ],
  [ 'other words for it', 'not now' ],
  [ 'a mark of no state there was', 'not now' ],
  [ 'other words for the section round it', 'not now' ],
  [ 'a delete of a section round it', 'not now' ],
  [ 'a tidy that would move it', 'not now' ],
  [ 'a delete of its arrow', 'saved' ],
  [ 'a move of what stands beside it', 'saved' ],
  [ 'a new part beside it', 'saved' ],
])('while he holds a part, %s is %s', async (what, is) => {
  const store = open();
  store.hold({ key: 'his', page: 'tab', part: 'b2' });
  const asked = { ...asks[ what ], by: 'clio' } as BlueprintEdit;
  const before = readFileSync(join(root, 'repo/map.blueprint.json'), 'utf8');
  const landed = await store.edit(asked);
  expect(landed.is).toBe(is);
  if (is === 'saved') return;
  // nothing of where it stands now
  expect(landed).toEqual({ held: 'b2', is, why: 'dima has b2' });
  expect(readFileSync(join(root, 'repo/map.blueprint.json'), 'utf8')).toBe(
    before,
  );
  // his own hand is never held up, and the same edit is judged anew after it
  const his = await store.edit({
    at:   [ 200, 200 ],
    by:   'dima',
    does: 'move',
    id:   'his',
    in:   's2',
    part: 'b2',
  });
  expect(his.is).toBe('saved');
  store.letGo('his');
  expect((await store.edit(asked)).is).toBe(
    what.startsWith('other words') || what.startsWith('a tidy')
      ? 'saved'
      : 'refused',
  );
});

it('takes back nothing that is in his hand', async () => {
  const store = open();
  await store.edit({ ...asks[ 'a move of it' ], by: 'clio' } as BlueprintEdit);
  store.hold({ key: 'his', page: 'tab', part: 'b2' });
  const undo = { by: 'clio', does: 'undo', id: 'back' } as const;
  expect((await store.edit(undo)).is).toBe('not now');
  store.letGo('his');
  expect((await store.edit(undo)).is).toBe('saved');
});

it('holds a part for one page, until 15 s after its last sign', () => {
  let now = 0;
  const file = join(root, 'holds.json');
  const holdsNow = () => createHolds(file, () => now);
  const holds = holdsNow();
  const isHeld = (by = holds) =>
    by.touchedBy(new Map(), [{ id: 'b2' }]) === 'b2';
  expect(holds.sign({ key: 'one', page: 'one', part: 'b2' })).toBe(true);
  expect(holds.sign({ key: 'two', page: 'two', part: 'b2' })).toBe(false);
  expect(holds.sign({ key: 'two', page: 'two', part: 'b3' })).toBe(true);
  // the next step of the same hand, before the edit of the one before is there
  expect(holds.sign({ key: 'zero', page: 'one', part: 'b2' })).toBe(true);
  now = 14_000;
  expect(holds.sign({ key: 'one', page: 'one', part: 'b2' })).toBe(true);
  now = 28_000;
  expect(isHeld()).toBe(true);
  // a server that starts anew, later than he could sign to it: his page has its time again
  now = 60_000;
  const again = holdsNow();
  expect(isHeld(again)).toBe(true);
  now = 75_000;
  expect(isHeld(again)).toBe(false);
  now = 29_000;
  expect(isHeld()).toBe(false);
  expect(holds.sign({ key: 'two', page: 'two', part: 'b2' })).toBe(true);
  holds.end('two');
  now = 40_000;
  expect(holds.sign({ key: 'late', page: 'one', part: 'b2' })).toBe(true);
  now = 54_000;
  // his edit could not be written yet
  holds.goOn('late');
  now = 68_000;
  expect(isHeld()).toBe(true);
  // he has another one in his hand by now
  holds.sign({ key: 'next', page: 'one', part: 'b3' });
  expect(isHeld()).toBe(true);
  // the clock is set back
  now = 5000;
  expect(isHeld()).toBe(false);
  // one that was on its way while his edit landed
  expect(holds.sign({ key: 'two', page: 'two', part: 'b2' })).toBe(true);
  expect(isHeld()).toBe(false);
});

describe('a hold that is over, and a server that starts after it', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const start = () => createHolds(join(root, 'holds.json'));
  const isHeld = (holds: ReturnType<typeof start>, id = 'b2') =>
    holds.touchedBy(new Map(), [{ id }]) === id;

  it('a tab closed in a drag: 20 s later no start brings it back, and his new tab takes the part', () => {
    start().sign({ key: 'one', page: 'one', part: 'b2' });
    vi.advanceTimersByTime(20_000);
    const next = start();
    expect(isHeld(next)).toBe(false);
    expect(next.sign({ key: 'two', page: 'two', part: 'b2' })).toBe(true);
  });

  it('one that a start brought back is over 15 s later for the next start too', () => {
    start().sign({ key: 'one', page: 'one', part: 'b2' });
    vi.advanceTimersByTime(5000);
    // that server is dead: only the next one can clear what it took over
    vi.clearAllTimers();
    expect(isHeld(start())).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(isHeld(start())).toBe(false);
  });

  it('of two, the one he goes on with stays', () => {
    const holds = start();
    holds.sign({ key: 'one', page: 'one', part: 'b2' });

    for (let count = 0; count < 5; count += 1) {
      holds.sign({ key: 'two', page: 'two', part: 'b3' });
      vi.advanceTimersByTime(5000);
    }
    const next = start();
    expect([ isHeld(next), isHeld(next, 'b3') ]).toEqual([ false, true ]);
  });

  it.each([ 'goOn', 'end' ] as const)(
    'a folder that is gone meanwhile is not made anew by «%s» or later, and the next drawing there keeps its own',
    (late) => {
      const file = join(root, 'gone/holds.json');
      let hasGone = false;
      const holds = createHolds(file, Date.now, () => {
        if (hasGone) throw new Error('gone');
      });
      holds.sign({ key: 'one', page: 'one', part: 'b2' });
      holds.sign({ key: 'two', page: 'two', part: 'b3' });
      renameSync(join(root, 'gone'), join(root, 'elsewhere'));
      hasGone = true;
      holds[ late ]('one');
      expect(existsSync(join(root, 'gone'))).toBe(false);
      mkdirSync(join(root, 'gone'));
      writeFileSync(file, 'its own');
      holds[ late ]('two');
      vi.advanceTimersByTime(20_000);
      expect(readFileSync(file, 'utf8')).toBe('its own');
    },
  );

  it('a server that died in the drag, and one that starts a day later', () => {
    start().sign({ key: 'one', page: 'one', part: 'b2' });
    vi.clearAllTimers();
    vi.advanceTimersByTime(86_400_000);
    expect(isHeld(start())).toBe(false);
  });
});
