import { expect, it } from 'vitest';

import { viewInOurs } from './messages.ts';
import {
  addressInOurs,
  argsInOurs,
  inOldNames,
  inOurNames,
  nameInOld,
  nameInOurs,
  pathInOurs,
} from './old-names.ts';

/** as a build wrote them, before the names changed and after */
const written = [
  [
    '"d1": {"at":[0,0],"board":"shop/Front.dc.html","text":"the board"},',
    '"d1": {"at":[0,0],"screen":"shop/Front.dc.html","text":"the board"},',
  ],
  [
    '{"asked":{"does":"add","kind":"board","part":{"board":"a"}}}',
    '{"asked":{"does":"add","kind":"screen","part":{"screen":"a"}}}',
  ],
  [
    '{"above":{"board":3,"box":1},"kind":"drawn anew"}',
    '{"above":{"screen":3,"box":1},"kind":"drawn anew"}',
  ],
  [
    '{ "boards" : "takes", "board"\n: "x" }',
    '{ "screens" : "takes", "screen"\n: "x" }',
  ],
  [
    '{"canvas":"map","job":"shop","path":"/canvas/map"}',
    '{"blueprint":"map","design":"shop","path":"/blueprint/map"}',
  ],
  [
    '{"job":"canvas/map","path":"/shop/board/Front"}',
    '{"design":"blueprint/map","path":"/shop/screen/Front"}',
  ],
  [
    '{"canvas/map/reply/1":{"to":{"called":"empty spot of the canvas"}}}',
    '{"blueprint/map/reply/1":{"to":{"called":"empty spot of the blueprint"}}}',
  ],
  [
    '{"spot":{"at":[0,0]},"address":{"name":"an empty spot of the canvas, nearest to s1: canvas"}}',
    '{"spot":{"at":[0,0]},"address":{"name":"an empty spot of the blueprint, nearest to s1: canvas"}}',
  ],
  [
    '{"spot":{"part":"d1"},"address":{"name":"board: the board","spoken":"a board with no words"}}',
    '{"spot":{"part":"d1"},"address":{"name":"screen: the board","spoken":"a screen with no words"}}',
  ],
  [
    '{"kind":"past vellum","parts":[{"fields":["at","board"],"id":"d1"}]}',
    '{"kind":"past vellum","parts":[{"fields":["at","screen"],"id":"d1"}]}',
  ],
  [
    '{"spot":{"part":"d1"},"to":{"called":"a board with no words"}}',
    '{"spot":{"part":"d1"},"to":{"called":"a screen with no words"}}',
  ],
] as const;

it.each(written)('reads one line under both names: %s', (old, now) => {
  expect(inOldNames(now)).toBe(old);
  expect(inOldNames(old)).toBe(old);
  expect(inOurNames(now)).toBe(inOurNames(old));
});

/** the list and its lines, which pr 303's way back leaves as they are */
const decided = [
  [
    '{"asks": [ { "id": "ask-3" } ],"path":"/shop/ask/3"}',
    '{"decisions": [ { "id": "ask-3" } ],"path":"/shop/decision/3"}',
  ],
  [
    '{"kind":"answer","ask":"ask-3","note":"ask"}',
    '{"kind":"answer","decision":"ask-3","note":"ask"}',
  ],
] as const;

it.each(decided)(
  'reads a decision under both names, and takes neither back: %s',
  (old, now) => {
    expect(inOurNames(now)).toBe(inOurNames(old));
    expect(inOldNames(now)).toBe(now);
    expect(inOldNames(old)).toBe(old);
  },
);

it('takes a design from a server of either build', () => {
  type Told = Parameters<typeof viewInOurs>[ 0 ];
  const decisions = [{ id: 'ask-3' }];
  const decision = { id: 'ask-3' };
  const read = {
    comments: [{ decision, number: 1 }, { number: 2 }],
    decisions,
    round:    2,
  };

  expect(viewInOurs(read as unknown as Told)).toEqual(read);
  expect(
    viewInOurs({
      asks:     decisions,
      comments: [{ ask: decision, number: 1 }, { number: 2 }],
      round:    2,
    } as unknown as Told),
  ).toEqual(read);
});

it('leaves his own words and everybody else’s names alone', () => {
  const his = [
    '{"text":"\\"board\\": the canvas","pick":"board","options":["job","canvas/map"]}',
    '{"text":"kind","note":"board"}',
    '{"address":{"name":"board: open","path":{"name":"board"}},"element":"x"}',
    '{"job":"canvas","path":"/shop/boards","title":"a board with no words"}',
    '{"text":"empty spot of the canvas"}',
    '{"asks":{"pick":"decision"},"text":"decision","title":"/shop/decision/3"}',
    '{"decisions":{"pick":"ask"},"path":"/decision/3"}',
    '{"address":{"path":{"id":"ask-3"},"name":"button: ask"},"id":"decision-4"}',
    '{"b1":{"at":[0,0],"text":"see ask-2, or /shop/ask/2 and \\"asks\\": [1]"}}',
    '{"text":"\\"fields\\":[\\"board\\"]"}',
    '{"board',
  ];

  for (const line of his) {
    const words = line.replaceAll(/"(?:job|board)":|"board$/gu, '');
    expect(
      inOurNames(line).replaceAll(
        /"(?:job|design|board|screen)":|"board$/gu,
        '',
      ),
    ).toBe(words);
    expect(inOldNames(line)).toBe(line);
  }
});

it('takes a line of the store by the name of its drawing alone', () => {
  expect(nameInOurs('blueprint/map/reply/1')).toBe(
    nameInOurs('canvas/map/reply/1'),
  );
  expect(nameInOurs('shop/ask-1/a canvas/job?')).toBe(
    'shop/ask-1/a canvas/job?',
  );

  // a design may be called by a word of ours
  for (const design of [ 'board', 'boards', 'job', 'boards/reply/1' ]) {
    expect(nameInOld(design)).toBe(design);
    expect(nameInOurs(design)).toBe(design);
  }
});

it.each([
  [ '/canvas', '/blueprint' ],
  [ '/canvas/map/comment/5', '/blueprint/map/comment/5' ],
  [ '/canvas/board/b4', '/blueprint/board/b4' ],
  [ '/shop/board/Front', '/shop/screen/Front' ],
  [ '/shop/ask/2', '/shop/decision/2' ],
  [ '/canvases/ask/2', '/canvases/decision/2' ],
  [ '/ask/ask/2', '/ask/decision/2' ],
  [ '/shop/ask/two', '/shop/ask/two' ],
  [ '/blueprint/ask/2', '/blueprint/ask/2' ],
])('leads an old link to its page: %s', (old, now) => {
  expect(pathInOurs(old)).toBe(now);
  expect(pathInOurs(now)).toBe(now);
});

it('takes a press of a page of the build before, and nothing that page asks to read', () => {
  expect(addressInOurs('/api/canvases/map/edit', false)).toBe(
    '/api/blueprints/map/edit',
  );
  expect(addressInOurs('/api/jobs/shop/answer', false)).toBe(
    '/api/designs/shop/answer',
  );
  expect(addressInOurs('/api/canvases', false)).toBe('/api/blueprints');
  expect(addressInOurs('/api/jobs/shop', true)).toBe('/api/jobs/shop');
  expect(addressInOurs('/boards/shop/a.dc.html?calm', true)).toBe(
    '/screens/shop/a.dc.html?calm',
  );
});

it('takes the old command as it was written, his words left alone', () => {
  expect(
    argsInOurs([ 'map', 'add', 'board', '--board', 'shop/a.dc.html', 'a board' ]),
  ).toEqual([ 'map', 'add', 'screen', '--screen', 'shop/a.dc.html', 'a board' ]);
  expect(argsInOurs([ 'map', 'change', 'board', 'board' ])).toEqual([
    'map',
    'change',
    'board',
    'board',
  ]);
  expect(argsInOurs([])).toEqual([]);
  const his = [ 'map', 'change', 'b1', '--', '--board' ];
  expect(argsInOurs(his)).toEqual(his);
});
