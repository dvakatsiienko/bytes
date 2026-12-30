import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { commentsBody, isAnswerToOther } from '../../wire/index.ts';
import type { CommentWrite, Written } from '../../wire/index.ts';
import {
  designCommentsToAgents,
  markDelivered,
  readDesign,
  readDesignLog,
  readHandedOver,
  sendToDesigner,
  writeAnswer,
  writeDesignComments,
} from './index.ts';

let design: string;
let ids = 0;

const screen = (body: string) => {
  writeFileSync(join(design, 'screens/a.dc.html'), body);
};

beforeEach(() => {
  design = mkdtempSync(join(tmpdir(), 'vellum-comments-'));
  mkdirSync(join(design, 'screens'));
  writeFileSync(
    join(design, 'screens/canvas.json'),
    JSON.stringify({ boards: { 'a.dc.html': { h: 1, w: 1, x: 0, y: 0 } } }),
  );
  screen('<main><button data-vellum="n1">Play</button></main>');
  writeFileSync(
    join(design, 'decisions.json'),
    JSON.stringify({ decisions: [], screens: 'screens', round: 1 }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

const newId = () => {
  ids += 1;

  return `w${ ids }`;
};

const play = {
  alike:   1,
  around:  '',
  beside:  { tag: '', words: '' },
  isAlone: true,
  kind:    'button',
  label:   'Play',
  name:    'button «Play»',
  number:  'n1',
  path:    { id: '', name: '', tags: 'main', words: '' },
  place:   1,
  rival:   0,
  shared:  1,
  steps:   'main',
  text:    'Play',
  twins:   1,
};

const opening = (text: string, id = newId()): CommentWrite => ({
  address: play,
  screen:  'a.dc.html',
  id,
  kind:    'open',
  text,
});

const say = async (
  by: string,
  kind: 'reopen' | 'remove' | 'reply' | 'resolve' | 'restore' | 'reword',
  comment: number,
  text = '',
) => {
  const id = newId();
  const write =
    kind === 'reopen' || kind === 'remove' || kind === 'restore'
      ? { comment, id, kind }
      : { comment, id, kind, text };
  const [ written ] = await writeDesignComments(design, by, [ write ]);

  return written && whyOf(written);
};

/** why it was refused, or `taken` */
const whyOf = (written: Written) => ('why' in written ? written.why : 'taken');

const numbers = ({ comments }: { comments: { number: number }[] }) =>
  comments.map(({ number }) => number);

/** the comments without the ids of the lines that made them so */
const shown = async () =>
  (await readDesign(design)).comments.map(({ fold, ...comment }) => ({
    ...comment,
    fold: { ...fold, said: [] },
  }));

const lineCount = () =>
  readFileSync(join(design, 'replies/comments.jsonl'), 'utf8')
    .trim()
    .split('\n').length;

it('keeps every word and one numbering when dima types while an agent answers forty', async () => {
  await writeDesignComments(
    design,
    'dima',
    Array.from({ length: 40 }, (_, index) => opening(`c${ index + 1 }`)),
  );
  const { comments } = await designCommentsToAgents(design).claim('clio');
  const answers = comments.map(({ number }): CommentWrite => ({
    comment: number,
    id:      newId(),
    kind:    'resolve',
    text:    `done ${ number }`,
  }));

  const [ , answered ] = await Promise.all([
    writeDesignComments(design, 'dima', [ opening('while you work') ]),
    writeDesignComments(design, 'clio', answers),
    writeDesignComments(design, 'dima', [ opening('and one more') ]),
    say('dima', 'reply', 40, 'wait, also this'),
  ]);

  const after = await readDesign(design);
  expect(answered.every((written) => whyOf(written) === 'taken')).toBe(true);
  expect(numbers(after)).toEqual(
    Array.from({ length: 42 }, (_, index) => index + 1),
  );
  expect(after.comments.filter(({ isNew }) => isNew)).toHaveLength(39);
  expect(after.comments[ 39 ]).toMatchObject({ state: 'open', turn: 'agent' });
});

it('adds nothing for a write that is tried again', async () => {
  const open = opening('once');
  const first = await writeDesignComments(design, 'dima', [ open ]);
  expect(await writeDesignComments(design, 'dima', [ open ])).toEqual(first);
  await designCommentsToAgents(design).claim('clio');
  await say('clio', 'reply', 1, 'which colour?');
  // another write under a used id is no retry: it is refused, never lost in silence
  await writeDesignComments(design, 'dima', [ opening('two') ]);
  const [ taken, refused ] = await writeDesignComments(design, 'dima', [
    { comment: 1, id: 'k', kind: 'reply', text: 'a' },
    { comment: 2, id: 'k', kind: 'reply', text: 'a' },
  ]);
  expect(taken).toEqual({ comment: 1, id: 'k' });
  expect(refused && whyOf(refused)).toContain('belongs to something');
  await designCommentsToAgents(design).read('clio');
  const lines = lineCount() + 1;
  // the same answer under a new id: the command was run twice
  expect(await say('clio', 'reply', 1, 'this colour?')).toBe('taken');
  expect(await say('clio', 'reply', 1, 'this colour?')).toBe('taken');
  expect(lineCount()).toBe(lines);
});

it('takes a removal or a reply that come at once, never both', async () => {
  await writeDesignComments(design, 'dima', [ opening('a'), opening('b') ]);
  await designCommentsToAgents(design).read('clio');

  expect(
    await Promise.all([
      say('dima', 'remove', 1),
      say('clio', 'reply', 1, 'late'),
      say('clio', 'reply', 2, 'first'),
      say('dima', 'remove', 2),
    ]),
  ).toEqual([
    'taken',
    'dima took it back',
    'taken',
    'an agent answered it, so resolve it instead',
  ]);
  expect(numbers(await readDesign(design))).toEqual([ 2 ]);
  // told once, and its number is not given out again
  expect(
    (await designCommentsToAgents(design).read('clio')).comments,
  ).toMatchObject([{ number: 1, state: 'taken back' }, { number: 2 }]);
  expect(numbers(await designCommentsToAgents(design).read('clio'))).toEqual([
    2,
  ]);
  await say('dima', 'reply', 2, 'ok');
  expect(
    await writeDesignComments(design, 'dima', [ opening('c') ]),
  ).toMatchObject([{ comment: 3 }]);
});

it('gives a comment back as it was, and tells it anew once an agent heard it was gone', async () => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  await sendToDesigner(design);
  await designCommentsToAgents(design).read('designer');
  const before = await shown();
  await say('dima', 'remove', 1);
  expect(await say('clio', 'restore', 1)).toBe('dima took it back');
  expect(await say('dima', 'restore', 1)).toBe('taken');
  expect(await shown()).toEqual(before);
  expect((await readDesign(design)).unsentComments).toBe(0);
  expect(await say('dima', 'restore', 1)).toBe('it is there already');

  await say('dima', 'remove', 1);
  await designCommentsToAgents(design).read('designer');
  await say('dima', 'restore', 1);
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ isUnsent: true, readBy: [], state: 'open' }],
    unsentComments: 1,
  });
  expect(await say('designer', 'reply', 1, 'ok')).toContain('read it again');

  // a refused answer tells it too
  await designCommentsToAgents(design).read('designer');
  await say('dima', 'remove', 1);
  expect(await say('designer', 'reply', 1, 'ok')).toBe('dima took it back');
  await say('dima', 'restore', 1);
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ isUnsent: true, readBy: [] }],
    unsentComments: 1,
  });
});

it('gives an agent only what waits for one, and one agent at a time', async () => {
  await writeDesignComments(design, 'dima', [ opening('a'), opening('b') ]);
  await writeDesignComments(design, 'clio', [ opening('look here') ]);

  const batches = await Promise.all([
    designCommentsToAgents(design).claim('clio'),
    designCommentsToAgents(design).claim('designer'),
  ]);
  expect(batches.map(numbers)).toEqual([[ 1, 2 ], []]);
  await designCommentsToAgents(design).read('designer');
  expect(await say('designer', 'reply', 1, 'me too')).toBe('clio is on it');

  await say('clio', 'resolve', 1, 'done');
  await say('clio', 'reply', 2, 'which one?');
  expect(
    numbers(await designCommentsToAgents(design).claim('designer')),
  ).toEqual([]);
  expect(await say('designer', 'reply', 2, 'this one')).toBe(
    'clio answered it already',
  );
  await say('dima', 'reply', 2, 'the left one');
  await say('dima', 'reply', 1, 'not quite');
  expect(
    numbers(await designCommentsToAgents(design).claim('designer')),
  ).toEqual([ 1, 2 ]);
});

it('frees a comment an agent took ten minutes ago and never answered', async () => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  await designCommentsToAgents(design).claim('clio');
  vi.useFakeTimers({ now: Date.now() + 9 * 60_000, toFake: [ 'Date' ] });
  expect(
    numbers(await designCommentsToAgents(design).claim('designer')),
  ).toEqual([]);
  vi.setSystemTime(Date.now() + 2 * 60_000);
  expect(await designCommentsToAgents(design).claim('designer')).toMatchObject({
    comments: [{ claim: { by: 'designer' }, number: 1 }],
    lapsed:   [{ by: 'clio', comment: 1 }],
  });
});

it('lets no agent answer past words of dima it has not read', async () => {
  await writeDesignComments(design, 'dima', [ opening('make it red') ]);
  expect(await say('clio', 'resolve', 1, 'done')).toBe('read it first');
  await designCommentsToAgents(design).claim('clio');
  await say('dima', 'reply', 1, 'no, blue');
  expect(await say('clio', 'resolve', 1, 'it is red')).toBe(
    'dima said more since you read it, so read it again first',
  );
  await designCommentsToAgents(design).read('clio');
  expect(await say('clio', 'resolve', 1, 'it is blue')).toBe('taken');
});

it('lets dima reword until an agent has read it, and keeps the old line', async () => {
  await writeDesignComments(design, 'dima', [ opening('rde') ]);
  expect(await say('dima', 'reword', 1, 'red')).toBe('taken');
  const { comments } = await designCommentsToAgents(design).read('clio');
  expect(comments[ 0 ]?.words.map(({ text }) => text)).toEqual([ 'red' ]);
  expect(await say('dima', 'reword', 1, 'blue')).toContain('has read it');
  expect(
    readFileSync(join(design, 'replies/comments.jsonl'), 'utf8'),
  ).toContain('rde');
});

it('says moved while the element is gone, and finds it once it is back', async () => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  const placeNow = async () => (await readDesign(design)).comments[ 0 ]?.place.is;
  expect(await placeNow()).toBe('here');
  screen('<main><button data-vellum="n2">Stop</button></main>');
  expect(await placeNow()).toBe('moved');
  screen('<main><p>new</p><button data-vellum="n1">Play</button></main>');
  expect(await placeNow()).toBe('here');
});

it('says what its element said then while it says something else, and nothing of one a template draws', async () => {
  screen(
    '<main><p>one two</p><button data-vellum="n1">Play it all</button></main>',
  );
  const about = structuredClone(opening('a'));
  if (about.kind !== 'open') throw new Error('it opens none');
  about.address.text = 'Play it all';
  await writeDesignComments(design, 'dima', [ about ]);
  const saidNow = async (words: string) => {
    screen(
      `<main><p>one two</p><button data-vellum="n1">${ words }</button></main>`,
    );
    const [ comment ] = (await readDesign(design)).comments;

    return [ comment?.place.is, comment?.saidThen, comment?.saysNow ];
  };
  expect(await saidNow('Play it all')).toEqual([ 'here', undefined, undefined ]);
  expect(await saidNow('Play it now')).toEqual([
    'here',
    'Play it all',
    'Play it now',
  ]);
  expect((await saidNow('Play it {{when}}'))[ 1 ]).toBeUndefined();

  // a sign has its label for words
  const sign = structuredClone(opening('b'));
  if (sign.kind !== 'open') throw new Error('it opens none');
  Object.assign(sign.address, { label: 'Delete the row', text: 'x' });
  await writeDesignComments(design, 'dima', [ sign ]);
  screen(
    '<main><p>one two</p><button data-vellum="n1" aria-label="Copy the row">x</button></main>',
  );
  expect((await readDesign(design)).comments[ 1 ]).toMatchObject({
    saidThen: 'Delete the row',
    saysNow:  'Copy the row',
  });
  // or none any more
  screen('<main><p>one two</p><button data-vellum="n1">x</button></main>');
  expect((await readDesign(design)).comments[ 1 ]).toMatchObject({
    saidThen: 'Delete the row',
    saysNow:  '',
  });
});

it('never gives a number again, also when its line is broken, and says which line', async () => {
  await writeDesignComments(design, 'dima', [ opening('a'), opening('b') ]);
  const path = join(design, 'replies/comments.jsonl');
  const [ first = '', second = '' ] = readFileSync(path, 'utf8').split('\n');
  writeFileSync(path, `${ first }\n${ second.slice(0, 60) }\n`);
  expect(
    await writeDesignComments(design, 'dima', [ opening('c') ]),
  ).toMatchObject([{ comment: 3 }]);
  expect(await readDesign(design)).toMatchObject({
    brokenComments: [ 'comments.jsonl line 2' ],
    comments:       [{ number: 1 }, { number: 3 }],
  });
  expect(
    await writeDesignComments(design, 'dima', [ opening('d') ]),
  ).toMatchObject([{ comment: 4 }]);
});

it('hands his words on comments to the designer once, with no answer beside them', async () => {
  await writeDesignComments(design, 'designer', [ opening('is this right?') ]);
  await writeDesignComments(design, 'dima', [ opening('red'), opening('gone') ]);
  await designCommentsToAgents(design).claim('clio');
  await say('clio', 'resolve', 2, 'done');
  await say('dima', 'remove', 3);
  // his only act on this one is that he resolved it
  await say('dima', 'resolve', 1);
  expect((await readDesign(design)).unsentComments).toBe(2);

  const sent = async () => {
    await sendToDesigner(design);
    const handover = (await readDesignLog(design)).handovers.at(-1);

    return {
      ...(await readHandedOver(design, handover?.handover ?? '')),
      id: handover?.id ?? '',
    };
  };
  const first = await sent();
  expect(first.comments).toMatchObject([
    { number: 1, state: 'resolved' },
    { number: 3, state: 'taken back' },
  ]);
  expect(first.resolved).toEqual([{ by: 'clio', comment: 2 }]);
  expect((await readDesign(design)).unsentComments).toBe(0);
  await sendToDesigner(design);
  expect((await readDesignLog(design)).handovers).toHaveLength(1);

  // the taken back one: a handover not printed yet tells it, so it is not told again
  await writeDesignComments(design, 'dima', [ opening('no') ]);
  await sendToDesigner(design);
  await designCommentsToAgents(design).read('clio');
  await say('dima', 'remove', 4);
  expect((await readDesign(design)).unsentComments).toBe(1);
  const late = (await readDesignLog(design)).handovers.at(-1)?.handover ?? '';
  expect((await readHandedOver(design, late)).comments).toMatchObject([
    { number: 4, state: 'taken back' },
  ]);
  expect((await readDesign(design)).unsentComments).toBe(0);

  // a wait that has not run yet keeps the round's file, and its mark lands
  await markDelivered(design, first.id, 1);
  expect((await readDesignLog(design)).delivered.has(first.id)).toBe(true);

  // another agent's look tells the designer nothing
  await writeDesignComments(design, 'dima', [ opening('blue') ]);
  await designCommentsToAgents(design).read('clio');
  expect((await readDesign(design)).unsentComments).toBe(1);
  // an agent's question hears it, his answer to that is new again
  await designCommentsToAgents(design).claim('clio');
  await say('clio', 'reply', 5, 'which blue?');
  expect((await readDesign(design)).unsentComments).toBe(0);
  await say('dima', 'reply', 5, 'sky');
  expect((await readDesign(design)).unsentComments).toBe(1);
  const second = await sent();
  expect(second.comments).toMatchObject([{ number: 5 }]);
  expect(second.resolved).toEqual([]);

  // its own look does: no call has them to bring after that
  await writeDesignComments(design, 'dima', [ opening('green') ]);
  expect((await readDesign(design)).unsentComments).toBe(1);
  await designCommentsToAgents(design).read('designer');
  expect((await readDesign(design)).unsentComments).toBe(0);
});

it('tells words he added after a handover with the next one, once', async () => {
  const textsOf = async (at: number) => {
    const { handovers } = await readDesignLog(design);
    const { comments } = await readHandedOver(
      design,
      handovers.at(at)?.handover ?? '',
    );

    return comments.map(({ words }) => words.map(({ text }) => text));
  };
  await writeDesignComments(design, 'dima', [ opening('red') ]);
  await sendToDesigner(design);
  // no wait ran yet, and he goes on
  await say('dima', 'reply', 1, 'dark red');
  expect(await textsOf(0)).toEqual([[ 'red' ]]);
  expect(await say('designer', 'resolve', 1, 'done')).toContain('said more');
  expect((await readDesign(design)).unsentComments).toBe(1);
  await sendToDesigner(design);
  expect(await textsOf(1)).toEqual([[ 'red', 'dark red' ]]);
  expect(await say('designer', 'resolve', 1, 'done')).toBe('taken');
});

it('gives a wait that wakes on the first line of a handover its comments too', async () => {
  const seen = new Set<string>();

  for (let round = 1; round <= 20; round += 1) {
    await writeDesignComments(design, 'dima', [ opening(`word ${ round }`) ]);
    const sending = sendToDesigner(design);
    let id: string | undefined;

    while (id === undefined)
      id = (await readDesignLog(design)).handovers.find(
        ({ handover }) => !seen.has(handover),
      )?.handover;
    seen.add(id);
    const { comments } = await readHandedOver(design, id);
    expect(comments.map(({ number }) => number)).toEqual([ round ]);
    await sending;
  }
});

it('opens nothing on a screen this design has not', async () => {
  await expect(
    writeDesignComments(design, 'dima', [
      { ...opening('a'), screen: '../decisions.json' } as CommentWrite,
    ]),
  ).rejects.toThrow('no screen');
  expect(existsSync(join(design, 'replies/comments.jsonl'))).toBe(false);
});

it('opens a note as a comment on the element that still has the pin of its decision, else on the whole screen', async () => {
  screen(
    '<helmet><style>p{}</style></helmet><main><p>see ask-1</p><p id="ask-1">Stop</p></main>',
  );
  const note = (pin: string) => ({
    screen: 'a.dc.html',
    id:     newId(),
    kind:   'open at pin' as const,
    pin,
    text:   'thinner',
  });
  const decision = { id: 'ask-2', question: 'how thick?', round: 1 };
  const notes = [ note('ask-1'), { ...note('ask-2'), decision }];
  const landed = await writeDesignComments(design, 'dima', notes);
  const { comments } = await readDesign(design);
  expect(
    comments.map(({ address, decision: about, place }) => [
      address.text,
      place.is,
      about,
    ]),
  ).toEqual([
    [ 'Stop', 'here', undefined ],
    [ expect.stringContaining('see ask-1'), 'here', decision ],
  ]);

  // sent again after a lost reply, with their screen gone since
  writeFileSync(join(design, 'screens/canvas.json'), '{"boards":{}}');
  unlinkSync(join(design, 'screens/a.dc.html'));
  expect(await writeDesignComments(design, 'dima', notes)).toEqual(landed);
});

it('finishes a handover that was cut short when its press comes again, a wake and a tick with one alike', async () => {
  const path = join(design, 'replies/comments.jsonl');
  const cut = () => {
    const lines = readFileSync(path, 'utf8').trimEnd().split('\n');
    expect(JSON.parse(lines.at(-1) ?? '')).toMatchObject({ kind: 'sent' });
    writeFileSync(path, `${ lines.slice(0, -1).join('\n') }\n`);
  };
  await writeDesignComments(design, 'dima', [ opening('one') ]);
  await sendToDesigner(design, 'send-1');
  cut();
  await sendToDesigner(design, 'send-1');
  expect((await readDesign(design)).unsentComments).toBe(0);

  screen('<p id="ask-1">pinned</p>');
  writeFileSync(
    join(design, 'decisions.json'),
    JSON.stringify({
      decisions: [
        {
          screen:   'a.dc.html',
          id:       'ask-1',
          kind:     'pick',
          options:  [ 'x' ],
          question: 'x?',
        },
      ],
      screens: 'screens',
      round:   1,
    }),
  );
  await writeDesignComments(design, 'dima', [ opening('two') ]);
  const tick = {
    id:      'ask-1',
    isReady: true,
    key:     'tick-1',
    note:    '',
    pick:    0,
    sendNow: true,
  };
  await writeAnswer(design, tick);
  cut();
  await writeAnswer(design, tick);
  await writeAnswer(design, tick);
  const { handovers } = await readDesignLog(design);
  const last = handovers.at(-1)?.handover ?? '';
  expect([
    (await readDesign(design)).unsentComments,
    new Set(handovers.map(({ handover }) => handover)).size,
    (await readHandedOver(design, last)).comments.map(
      ({ words }) => words[ 0 ]?.text,
    ),
  ]).toEqual([ 0, 2, [ 'two' ]]);
});

it('waits for an agent only over a question that agent opened', async () => {
  const about = async () => {
    const { comments } = await readDesign(design);

    return comments.map(({ asker, turn, words }) =>
      isAnswerToOther({ asker, words }, 'designer') ? asker : turn,
    );
  };
  await writeDesignComments(design, 'dima', [ opening('thinner') ]);
  await writeDesignComments(design, 'clio', [ opening('which blue?') ]);
  await writeDesignComments(design, 'clio', [
    opening('i made it blue'),
    opening('and the edge red'),
  ]);
  await designCommentsToAgents(design).read('clio', [ 1 ]);
  await say('clio', 'reply', 1, 'how thin?');
  await say('dima', 'reply', 1, '2px');
  await say('dima', 'reply', 2, 'the dark one');
  await say('dima', 'resolve', 3);
  await say('dima', 'reopen', 3);
  await say('clio', 'resolve', 4, 'done');
  await say('dima', 'reply', 4, 'not quite');
  expect(await about()).toEqual([ 'agent', 'clio', 'agent', 'agent' ]);
});

it('leaves his answer to another agent out of every send', async () => {
  await writeDesignComments(design, 'clio', [ opening('which blue?') ]);
  await say('dima', 'reply', 1, 'the dark one');
  await sendToDesigner(design, 'h1');
  expect((await readDesignLog(design)).handovers).toEqual([]);
  await writeDesignComments(design, 'dima', [ opening('thinner') ]);
  await sendToDesigner(design, 'h2');
  expect([
    (await readDesign(design)).unsentComments,
    (await readHandedOver(design, 'h2')).comments.map(({ number }) => number),
    (await designCommentsToAgents(design).claim('clio')).comments[ 0 ]?.number,
  ]).toEqual([ 0, [ 2 ], 1 ]);
  // the designer asked first, so it hears him whoever asked on in the middle
  await writeDesignComments(design, 'designer', [ opening('A or B?') ]);
  await say('clio', 'reply', 3, 'and which blue?');
  await say('dima', 'reply', 3, 'B, the dark one');
  await sendToDesigner(design, 'h3');
  expect((await readHandedOver(design, 'h3')).comments).toMatchObject([
    { number: 3 },
  ]);
});

it('keeps news for the designer when another agent says one word more', async () => {
  const news = async (key: string) => {
    await sendToDesigner(design, key);

    return (await readHandedOver(design, key)).answered;
  };
  await writeDesignComments(design, 'dima', [ opening('thinner') ]);
  await writeDesignComments(design, 'designer', [ opening('or red?') ]);
  await designCommentsToAgents(design).read('clio', [ 1 ]);
  await say('clio', 'reply', 1, 'how thin?');
  await say('clio', 'reply', 1, '1 or 2 px?');
  await say('clio', 'reply', 2, 'i would take red');
  await writeDesignComments(design, 'dima', [ opening('something to send') ]);
  expect([
    (await readDesign(design)).comments.map(({ isUnlinked }) => isUnlinked),
    await news('h1'),
  ]).toEqual([[ false, true, false ], [{ by: 'clio', comment: 1 }]]);
});

it('gives the designer his answer to its question, whoever speaks after', async () => {
  await writeDesignComments(design, 'designer', [
    opening('wider?'),
    opening('red?'),
    opening('round?'),
  ]);

  for (const number of [ 1, 2, 3 ])
    await say('dima', 'reply', number, `yes to ${ number }`);
  expect((await designCommentsToAgents(design).claim('clio')).comments).toEqual(
    [],
  );
  await designCommentsToAgents(design).read('clio');
  await say('clio', 'reply', 1, 'i agree');
  await say('clio', 'reply', 1, 'and more');
  await say('clio', 'resolve', 2, 'done');
  await say('clio', 'reply', 3, 'how round?');
  await say('dima', 'reply', 3, 'a little');
  expect((await readDesign(design)).unsentComments).toBe(3);
  await designCommentsToAgents(design).read('clio');
  await say('clio', 'reply', 3, 'ok');
  expect((await readDesign(design)).unsentComments).toBe(3);

  await sendToDesigner(design, 'h1');
  const { answered, comments, resolved } = await readHandedOver(design, 'h1');
  expect([
    comments.map(({ words }) => words[ 1 ]?.text),
    answered,
    resolved,
    (await readDesign(design)).unsentComments,
  ]).toEqual([[ 'yes to 1', 'yes to 2', 'yes to 3' ], [], [], 0 ]);
});

it('gives the designer his tick once, with his words, and its next round under the same number', async () => {
  await ask('Bigger?', 'yes, 44 px');
  await say('dima', 'reply', 1, 'only on the phone');
  // words with no tick are no answer yet: they stay when he sends
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ asks: { is: 'open' }, turn: 'dima' }],
    unsentComments: 0,
  });
  expect(await mark('tick', 'yes: yes, 44 px')).toBe('taken');
  // a second tab
  expect(await mark('tick', 'yes: yes, 44 px')).toBe('taken');

  const [ handover = '' ] = await sent();
  expect((await readHandedOver(design, handover)).comments).toMatchObject([
    {
      asks:  { is: 'ticked', pick: 'yes, 44 px' },
      state: 'open',
      words: [
        { text: 'Bigger?' },
        { text: 'only on the phone' },
        { mark: 'tick', text: '' },
      ],
    },
  ]);
  expect(await sent()).toEqual([ handover ]);

  await writeDesignComments(design, 'designer', [
    {
      asks:    { pick: 'blue' },
      comment: 1,
      id:      newId(),
      kind:    'reply',
      text:    'And the colour?',
    },
  ]);
  // pressed on the question before this one
  expect(await mark('tick', 'yes: yes, 44 px')).toBe(
    'designer said more since',
  );
  expect((await readDesign(design)).comments).toMatchObject([
    { asks: { is: 'open', pick: 'blue' }, number: 1, turn: 'dima' },
  ]);
  expect(await mark('replay', 'warmer ones', 2)).toBe('taken');
  expect((await readDesign(design)).comments).toMatchObject([
    { asks: { is: 'replay' }, isUnsent: true, turn: 'agent' },
  ]);
});

it('takes a tick back without a trace until an agent was told, and tells it after that', async () => {
  await ask('Bigger?');
  const before = await shown();
  await mark('tick', 'yes');
  await mark('off', 'not yet, I take that back');
  expect(await shown()).toEqual(before);
  expect(await sent()).toEqual([]);

  await mark('tick', 'yes');
  const [ first = '' ] = await sent();
  await readHandedOver(design, first);
  const told = await shown();
  await mark('off', 'not yet, I take that back');
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ asks: { is: 'open' }, turn: 'dima' }],
    unsentComments: 1,
  });
  await mark('tick', 'yes');
  expect(await shown()).toEqual(told);

  // more words change what he said, and a tick after them sends them
  await say('dima', 'reply', 1, 'but not today');
  await mark('tick', 'yes');
  const [ , second = '' ] = await sent();
  expect((await readHandedOver(design, second)).comments).toMatchObject([
    {
      asks:  { is: 'ticked' },
      words: [
        {},
        { mark: 'tick' },
        { text: 'but not today' },
        { mark: 'tick' },
      ],
    },
  ]);
});

it('sends what he says on a question after an agent heard, settled or shared it', async () => {
  await ask('Bigger?');
  await mark('tick', 'only here');
  await mark('off', 'not yet, I take that back');
  // the words he ticked it with stay, with no empty line behind them
  expect((await readDesign(design)).comments[ 0 ]?.words).toMatchObject([
    {},
    { text: 'only here' },
  ]);
  await mark('tick', 'yes');
  // ticked again with nothing typed, those words are his answer: they may say no
  expect((await readDesign(design)).comments[ 0 ]?.words.at(-1)).toMatchObject({
    isAnswer: true,
    text:     '',
  });
  const [ first = '' ] = await sent();
  await readHandedOver(design, first);
  await mark('off', 'not yet, I take that back');
  // another agent's look tells the designer nothing
  await designCommentsToAgents(design).read('clio');
  await say('dima', 'reply', 1, 'hm, wait');
  expect(await readDesign(design)).toMatchObject({ unsentComments: 1 });

  await sent();
  await designCommentsToAgents(design).read('designer');
  await say('designer', 'resolve', 1, 'done');
  await say('dima', 'reply', 1, 'it is still wrong');
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ state: 'open', turn: 'agent' }],
    unsentComments: 1,
  });
  // ticked and taken off, it is still the one's that took it on
  await mark('tick', 'yes', 2);
  await designCommentsToAgents(design).claim('bob');
  await mark('off', 'not yet, I take that back', 2);
  expect((await readDesign(design)).comments[ 0 ]?.claim?.by).toBe('bob');

  await sent();
  await say('dima', 'reply', 1, 'and the shadow');
  // taken back, his tick leaves the words he said before it to be told
  await mark('tick', 'yes', 2);
  await mark('off', 'not yet, I take that back', 2);
  expect(await readDesign(design)).toMatchObject({ unsentComments: 1 });
  await mark('tick', 'yes', 2);
  await sent();
  await mark('off', 'not yet, I take that back', 2);
  await mark('tick', 'yes', 2);
  // the designer was told just that
  expect(await readDesign(design)).toMatchObject({ unsentComments: 0 });
});

it('keeps a tick the designer has not read from another agent’s next round', async () => {
  await ask('Bigger?', 'yes');
  await mark('tick', 'yes: yes');
  await designCommentsToAgents(design).read('clio');
  const reply = async () => {
    const [ written ] = await writeDesignComments(design, 'clio', [
      { comment: 1, id: newId(), kind: 'reply', text: 'And the colour?' },
    ]);

    return written && whyOf(written);
  };
  expect(await reply()).toContain('dima answered designer');
  // she saw a yes that he takes back, though she was not the one it was for
  await mark('off', 'not yet, I take that back');
  expect(await reply()).toContain('read it again');
  await mark('tick', 'yes: yes');
  await sent();
  await designCommentsToAgents(design).read('designer');
  await designCommentsToAgents(design).read('clio');
  expect(await reply()).toBe('taken');
});

it('never makes a tick of his the business of an agent that did not ask', async () => {
  await writeDesignComments(design, 'clio', [
    { ...opening('Bigger?'), asks: {} } as CommentWrite,
  ]);
  await mark('tick', 'yes');
  await designCommentsToAgents(design).read('clio');
  await mark('off', 'not yet, I take that back');
  expect(await readDesign(design)).toMatchObject({
    comments:       [{ asker: 'clio', isUnsent: true, turn: 'dima' }],
    unsentComments: 0,
  });
  // a tick that names no question could be a yes to any
  const [ blind ] = await writeDesignComments(design, 'dima', [
    { comment: 1, id: newId(), kind: 'reply', mark: 'tick', text: 'yes' },
  ]);
  expect(blind && whyOf(blind)).toContain('which question');
});

/** a line as a server of its own puts it down */
const line = (fields: object) => ({
  at: '2026-12-24T01:00:00.000Z',
  id: newId(),
  ...fields,
});
const openLine = (comment: number, author: string, text: string) =>
  line({
    address: play,
    author,
    screen:  'a.dc.html',
    comment,
    kind:    'open',
    text,
  });

it('shows both comments two servers gave one number, and moves neither as the log grows', async () => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  const path = join(design, 'replies/comments.jsonl');
  const lines = [
    openLine(12, 'dima', 'the first'),
    line({ author: 'crow', comments: [ 12 ], kind: 'read' }),
    openLine(12, 'dima', 'the second'),
    // crow had read one alone; clio is not told of in the log
    line({ author: 'crow', comment: 12, kind: 'reply', text: 'for the first' }),
    line({ author: 'clio', comment: 12, kind: 'reply', text: 'for one' }),
    line({ author: 'clio', comment: 12, kind: 'resolve', text: 'done' }),
    line({
      author:   'dima',
      comments: [ 12 ],
      done:     [],
      handover: 'h',
      kind:     'sent',
    }),
    openLine(13, 'dima', 'the real one'),
  ];
  const texts = async () =>
    new Map(
      (await readDesign(design)).comments.map(({ number, words }) => [
        number,
        words.map(({ maybeOn, text }) => (maybeOn ? `${ text }?` : text)),
      ]),
    );
  const seen: number[][] = [];

  for (const one of lines) {
    appendFileSync(path, `${ JSON.stringify(one) }\n`);
    seen.push([ ...(await texts()).keys() ]);
  }

  expect(seen.map((keys) => keys.slice(1))).toEqual([
    [ 12 ],
    [ 12 ],
    ...Array.from({ length: 5 }, () => [ 12, 100_012 ]),
    [ 12, 100_012, 13 ],
  ]);
  const first = [ 'the first', 'for the first', 'for one?', 'done?' ];
  const second = [ 'the second', 'for one?', 'done?' ];
  expect(await texts()).toEqual(
    new Map([
      [ 1, [ 'a' ]],
      [ 12, first ],
      [ 100_012, second ],
      [ 13, [ 'the real one' ]],
    ]),
  );
  // neither is settled by a word that may be the other's, and his own still goes
  expect((await readDesign(design)).comments).toMatchObject([
    {},
    { state: 'open' },
    { isUnsent: true, state: 'open', twinOf: 12 },
    {},
  ]);

  const unsure = (author: string, comment: number) =>
    appendFileSync(
      path,
      `${ JSON.stringify(line({ author, comment, kind: 'resolve', text: 'me too' })) }\n`,
    );

  // from here each is meant by its own number, and the count goes on past both
  await designCommentsToAgents(design).read('clio');
  expect(await say('clio', 'resolve', 100_012, 'the second is done')).toBe(
    'taken',
  );
  expect(await say('clio', 'resolve', 12, 'the first is done')).toBe('taken');
  // one more agent settles «#12», and saw neither: what is settled stays so
  unsure('codie', 12);
  const { comments } = await readDesign(design);
  expect(comments.map(({ state }) => state)).toEqual([
    'open',
    'resolved',
    'resolved',
    'open',
  ]);
  expect(comments[ 1 ]?.words.map(({ maybeOn }) => maybeOn).slice(-2)).toEqual([
    undefined,
    [ 100_012 ],
  ]);
  expect(
    await writeDesignComments(design, 'dima', [ opening('next') ]),
  ).toMatchObject([{ comment: 14 }]);

  // nor does it settle one he took back, once he wants it again
  for (const text of [ 'one more', 'and its twin' ])
    appendFileSync(path, `${ JSON.stringify(openLine(20, 'dima', text)) }\n`);
  expect(await say('dima', 'remove', 100_020)).toBe('taken');
  unsure('codie', 20);
  expect(await say('dima', 'restore', 100_020)).toBe('taken');
  expect((await readDesign(design)).comments.at(-1)).toMatchObject({
    number: 100_020,
    state:  'open',
  });
});

/** what each of two comments with the number 12 says and how it stands, after these lines of an older server */
const twinsAfter = async (
  [ first, second ]: readonly [string, string],
  ...lines: readonly object[]
) => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  const path = join(design, 'replies/comments.jsonl');

  for (const one of [
    openLine(12, first, 'one'),
    openLine(12, second, 'two'),
    ...lines.map((said) => line({ comment: 12, text: '', ...said })),
  ])
    appendFileSync(path, `${ JSON.stringify(one) }\n`);

  return (await readDesign(design)).comments
    .filter(({ number }) => number % 1000 === 12)
    .map(({ state, turn, words }) =>
      [
        state,
        turn,
        ...words
          .slice(1)
          .map(
            ({ kind, maybeOn, text }) => `${ text || kind }${ maybeOn ? '?' : '' }`,
          ),
      ].join(' '),
    );
};
const read12 = { comment: undefined, comments: [ 12 ], kind: 'read' };

it.each([
  [
    'an agent that opened one and read «#12» may mean either',
    [ 'clio', 'dima' ],
    [
      { author: 'clio', ...read12 },
      { author: 'clio', kind: 'resolve', text: 'done' },
    ],
    [ 'open dima done?', 'open agent done?' ],
  ],
  [
    'one that opened the first and never read since means its own',
    [ 'clio', 'dima' ],
    [{ author: 'clio', kind: 'resolve', text: 'done' }],
    [ 'resolved nobody done', 'open agent' ],
  ],
  [
    'an answer that may be the other’s leaves both to the agents',
    [ 'dima', 'dima' ],
    [{ author: 'clio', kind: 'reply', text: 'which?' }],
    [ 'open agent which??', 'open agent which??' ],
  ],
  [
    'what he takes back of two is told on both and takes neither',
    [ 'dima', 'dima' ],
    [{ author: 'dima', kind: 'remove' }],
    [ 'open agent remove?', 'open agent remove?' ],
  ],
  [
    'he can’t have said more on one he took back',
    [ 'dima', 'dima' ],
    [
      { author: 'dima', comment: 100_012, kind: 'remove' },
      { author: 'dima', kind: 'reply', text: 'more' },
    ],
    [ 'open agent more' ],
  ],
  [
    'nor reopen one that is open',
    [ 'dima', 'dima' ],
    [
      { author: 'clio', comment: 100_012, kind: 'resolve', text: 'done' },
      { author: 'dima', kind: 'reopen' },
    ],
    [ 'open agent', 'open agent done reopen' ],
  ],
] as const)(
  'tells two comments of one number apart: %s',
  async (_what, by, lines, stand) => {
    expect(await twinsAfter(by, ...lines)).toEqual(stand);
  },
);

it('takes no comment for a twin that an older build only counted up to', async () => {
  await writeDesignComments(design, 'dima', [ opening('a') ]);
  const path = join(design, 'replies/comments.jsonl');

  for (const one of [
    openLine(12, 'dima', 'one'),
    openLine(12, 'dima', 'two'),
    openLine(100_013, 'dima', 'counted on by the older one'),
    openLine(13, 'dima', 'the real one'),
    line({ author: 'clio', comment: 13, kind: 'resolve', text: 'done' }),
  ])
    appendFileSync(path, `${ JSON.stringify(one) }\n`);
  expect(
    (await readDesign(design)).comments.map(({ number, state }) => [
      number,
      state,
    ]),
  ).toEqual([
    [ 1, 'open' ],
    [ 12, 'open' ],
    [ 100_012, 'open' ],
    [ 100_013, 'open' ],
    [ 13, 'resolved' ],
  ]);
});

it('reads an old comment that says more than a new one may', async () => {
  await writeDesignComments(design, 'clio', [
    { ...opening('Bigger?'), asks: { pick: 'yes' } } as CommentWrite,
  ]);
  await mark('replay', 'why?');
  const path = join(design, 'replies/comments.jsonl');
  const long = 'x'.repeat(301);
  const text = readFileSync(path, 'utf8');
  writeFileSync(path, text.replace('"pick":"yes"', `"pick":"${ long }"`));
  expect(await readDesign(design)).toMatchObject({
    brokenComments: [],
    comments:       [{ asks: { pick: long }, words: [{ pick: long }, {}] }],
  });
  expect(
    commentsBody.safeParse({
      by:     'clio',
      writes: [{ ...opening('Bigger?'), asks: { pick: long } }],
    }).success,
  ).toBe(false);
});

const ask = (text: string, pick?: string) =>
  writeDesignComments(design, 'designer', [
    {
      ...opening(text),
      asks: pick === undefined ? {} : { pick },
    } as CommentWrite,
  ]);

const mark = async (is: 'off' | 'replay' | 'tick', text: string, saw = 1) => {
  const [ written ] = await writeDesignComments(design, 'dima', [
    { comment: 1, id: newId(), kind: 'reply', mark: is, saw, text },
  ]);

  return written && whyOf(written);
};

/** the handovers there are once he pressed send */
const sent = async () => {
  await sendToDesigner(design).catch((error: Error) => {
    if (!error.message.startsWith('nothing new')) throw error;
  });
  const path = join(design, 'replies/comments.jsonl');

  return readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .flatMap((line) => {
      const { handover, kind } = JSON.parse(line);

      return kind === 'sent' ? [ handover as string ] : [];
    });
};
