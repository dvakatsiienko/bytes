import { expect, it } from 'vitest';

import { inOldNames, inOurNames, nameInOurs } from './old-names.ts';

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
] as const;

it.each(written)('reads one line under both names: %s', (old, now) => {
  expect(inOldNames(now)).toBe(old);
  expect(inOldNames(old)).toBe(old);
  expect(inOurNames(now)).toBe(inOurNames(old));
});

it('leaves his own words and everybody else’s names alone', () => {
  const his = [
    '{"text":"\\"board\\": the canvas","pick":"board","options":["job","canvas/map"]}',
    '{"text":"kind","note":"board"}',
    '{"address":{"name":"board: open","path":{"name":"board"}},"element":"x"}',
    '{"job":"canvas","path":"/shop/boards","title":"a board with no words"}',
    '{"text":"empty spot of the canvas"}',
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
});
