import { once } from 'node:events';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import {
  addedPicture,
  designApi,
  MOST_BYTES,
  PICTURE_GONE,
} from '../../wire/index.ts';
import { inDesigns } from '../inside.ts';
import { createVellum } from './index.ts';
import { watchDesign } from './watch-design.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-designs-'));
const vellum = createVellum({
  blueprints: { data: undefined, repos: [] },
  dist:       join(root, 'dist'),
  health:     { app: 'vellum', code: '', designs: root, pid: 0, started: '' },
  runtime:    '',
});
const server = createServer(vellum.handle);
let origin = '';

beforeAll(async () => {
  for (const design of [ 'cv', 'speak' ]) {
    mkdirSync(join(root, design, 'screens'), { recursive: true });
    writeFileSync(
      join(root, design, 'screens/canvas.json'),
      JSON.stringify({ boards: { 'a.dc.html': { h: 1, w: 1, x: 0, y: 0 } } }),
    );
    writeFileSync(
      join(root, design, 'screens/a.dc.html'),
      '<p id="ask-1"></p>',
    );
    writeFileSync(
      join(root, design, 'decisions.json'),
      JSON.stringify({
        decisions: [
          { screen: 'a.dc.html', id: 'ask-1', kind: 'open', question: 'q?' },
        ],
        screens: 'screens',
        round:   1,
      }),
    );
  }
  server.listen(0, 'localhost');
  await once(server, 'listening');
  origin = `http://localhost:${ (server.address() as AddressInfo).port }`;
});

afterAll(() => {
  vellum.stop();
  server.close();
});

it('saves an answer in the design it names, and tells the pages of that design', async () => {
  const events = await fetch(`${ origin }${ designApi('cv', 'events') }`);
  const lines = events.body?.pipeThrough(new TextDecoderStream()).getReader();
  // said on every connect
  expect((await lines?.read())?.value).toContain('changed');

  const saved = await fetch(`${ origin }${ designApi('cv', 'answer') }`, {
    body:    JSON.stringify({ id: 'ask-1', note: 'mine', pick: null }),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(saved.status).toBe(200);
  expect((await lines?.read())?.value).toContain('changed');
  expect(
    readFileSync(join(root, 'cv/replies/round-1.jsonl'), 'utf8'),
  ).toContain('mine');
  const other = await (await fetch(`${ origin }${ designApi('speak') }`)).json();
  expect(other).toMatchObject({ decisions: [{ state: 'open' }] });
});

it.each([ 'claim', 'read' ])(
  'spends his call once the designer has all it brought by «%s»',
  async (how) => {
    const post = async (path: string, body: object) => {
      const response = await fetch(`${ origin }${ designApi('speak', path) }`, {
        body:    JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method:  'POST',
      });
      expect(response.status).toBe(200);
    };
    const spent = () =>
      readFileSync(join(root, 'speak/replies/round-1.jsonl'), 'utf8').split(
        '"delivered"',
      ).length;
    await post('comments', {
      by:     'dima',
      writes: [
        {
          id:     `spent-${ how }`,
          kind:   'open at pin',
          pin:    'ask-1',
          screen: 'a.dc.html',
          text:   how,
        },
      ],
    });
    await post('send', { key: `call-${ how }` });
    const before = spent();
    await post(`comments/${ how }`, { by: 'designer' });
    expect(spent()).toBe(before + 1);
  },
);

it('tells of a save in a screens folder that came late, and in one made anew', async () => {
  const design = join(root, 'late');
  mkdirSync(design);
  writeFileSync(
    join(design, 'decisions.json'),
    JSON.stringify({ decisions: [], screens: 'takes/v1', round: 1 }),
  );
  const tell = vi.fn();
  const stop = watchDesign(design, tell);
  /** what the change before it had to tell is over */
  const isToldOf = async (change: () => void) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });
    tell.mockClear();
    change();
    await vi.waitFor(() => expect(tell).toHaveBeenCalled(), 2000);
  };
  const screens = join(design, 'takes/v1');
  const save = () => writeFileSync(join(screens, 'a.dc.html'), '<p></p>');

  try {
    await isToldOf(() => mkdirSync(screens, { recursive: true }));
    await isToldOf(save);
    await isToldOf(() => {
      renameSync(join(design, 'takes'), join(root, 'away'));
      cpSync(join(root, 'away'), join(design, 'takes'), { recursive: true });
    });
    await isToldOf(save);
    // a link that leads to itself, and a folder again
    await isToldOf(() => {
      renameSync(screens, join(root, 'away-too'));
      symlinkSync(screens, screens);
    });
    await isToldOf(() => {
      unlinkSync(screens);
      mkdirSync(screens);
    });
    await isToldOf(save);
  } finally {
    stop();
  }
});

it('knows no design outside its folder', async () => {
  const climbed = await fetch(
    `${ origin }/api/designs/..%2F${ root.split('/').pop() }%2Fcv`,
  );
  expect(climbed.status).toBe(404);
});

it('serves and reads no screen outside the designs folder, by a link or by its path', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'vellum-outside-'));
  writeFileSync(join(outside, 'canvas.json'), '{"boards":{}}');
  writeFileSync(join(outside, 'secret.txt'), 'secret');
  const decisions = (screens: string) =>
    JSON.stringify({ decisions: [], screens, round: 1 });
  mkdirSync(join(root, 'linked'));
  symlinkSync(outside, join(root, 'linked/screens'));
  writeFileSync(join(root, 'linked/decisions.json'), decisions('screens'));
  // nor by a folder in the screens folder, nor is what he says written out there
  mkdirSync(join(root, 'nested/screens'), { recursive: true });
  writeFileSync(join(root, 'nested/decisions.json'), decisions('screens'));
  symlinkSync(outside, join(root, 'nested/screens/sub'));
  writeFileSync(
    join(root, 'nested/screens/canvas.json'),
    '{"boards":{"sub/b.dc.html":{"h":1,"w":1,"x":0,"y":0}}}',
  );

  for (const design of [ 'told', 'told-later' ]) {
    mkdirSync(join(root, design, 'screens'), { recursive: true });
    writeFileSync(join(root, design, 'screens/canvas.json'), '{"boards":{}}');
    writeFileSync(join(root, design, 'decisions.json'), decisions('screens'));
  }
  symlinkSync(outside, join(root, 'told/replies'));
  // a dead link is made real by the first write
  mkdirSync(join(root, 'told-later/replies'));
  symlinkSync(
    join(outside, 'said.jsonl'),
    join(root, 'told-later/replies/round-1.jsonl'),
  );
  mkdirSync(join(root, 'climbs'));
  writeFileSync(join(root, 'climbs/decisions.json'), decisions(outside));
  // the folder is its own, and a screen in it is not: it is neither read nor numbered
  mkdirSync(join(root, 'strays/screens'), { recursive: true });
  writeFileSync(join(root, 'strays/decisions.json'), decisions('screens'));
  writeFileSync(
    join(root, 'strays/screens/canvas.json'),
    '{"boards":{"b.dc.html":{"h":1,"w":1,"x":0,"y":0}}}',
  );
  writeFileSync(join(outside, 'b.dc.html'), '<main><p>hers</p></main>');
  symlinkSync(
    join(outside, 'b.dc.html'),
    join(root, 'strays/screens/b.dc.html'),
  );
  // a decision names its screen by itself, and one that is applied is not looked for in the canvas
  mkdirSync(join(root, 'decisions-out/screens'), { recursive: true });
  writeFileSync(
    join(root, 'decisions-out/screens/canvas.json'),
    '{"boards":{}}',
  );
  writeFileSync(
    join(root, 'decisions-out/decisions.json'),
    JSON.stringify({
      decisions: [
        {
          applied: { at: '', in: 'v1' },
          screen:  relative(
            join(root, 'decisions-out/screens'),
            join(outside, 'b.dc.html'),
          ),
          id:       'ask-1',
          kind:     'open',
          question: '?',
        },
      ],
      screens: 'screens',
      round:   1,
    }),
  );
  // another design's screens are no secret
  mkdirSync(join(root, 'shares'));
  writeFileSync(
    join(root, 'shares/decisions.json'),
    decisions('../cv/screens'),
  );
  symlinkSync(
    join(outside, 'secret.txt'),
    join(root, 'speak/screens/secret.txt'),
  );
  const get = async (path: string) => (await fetch(`${ origin }${ path }`)).status;

  expect(await get('/screens/linked/secret.txt')).toBe(400);
  expect(await get('/screens/climbs/secret.txt')).toBe(400);
  expect(await get(designApi('linked'))).toBe(400);
  expect(await get(designApi('strays'))).toBe(400);
  expect(await get(designApi('nested'))).toBe(503);

  for (const design of [ 'told', 'told-later' ]) {
    expect(await get(designApi(design))).toBe(400);
    const said = await fetch(`${ origin }${ designApi(design, 'round') }`, {
      body:    '{}',
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });
    expect(said.status).toBe(400);
  }
  expect(readdirSync(outside).toSorted()).toEqual([
    'b.dc.html',
    'canvas.json',
    'secret.txt',
  ]);
  const round = await fetch(`${ origin }${ designApi('strays', 'round') }`, {
    body:    '{}',
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(await round.json()).toMatchObject({
    failed:  [{ screen: 'b.dc.html' }],
    written: [],
  });
  const answer = await fetch(
    `${ origin }${ designApi('decisions-out', 'answer') }`,
    {
      body:    JSON.stringify({ id: 'ask-1', note: 'hers', pick: null }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    },
  );
  expect(answer.status).toBe(503);
  expect(existsSync(join(root, 'decisions-out/replies'))).toBe(false);
  expect(readFileSync(join(outside, 'b.dc.html'), 'utf8')).toBe(
    '<main><p>hers</p></main>',
  );
  expect(await get('/screens/speak/secret.txt')).toBe(404);
  expect(await get('/screens/shares/a.dc.html')).toBe(200);
});

it('gives a screen to no other site, and to every page only locked', async () => {
  const { screenFiles } = await (
    await fetch(`${ origin }${ designApi('cv') }`)
  ).json();
  const ask = (path: string, headers: Record<string, string> = {}) =>
    fetch(`${ origin }${ path }`, { headers, redirect: 'manual' });
  const elsewhere = {
    'sec-fetch-dest': 'empty',
    'sec-fetch-site': 'cross-site',
  };
  expect((await ask('/screens/cv/a.dc.html', elsewhere)).status).toBe(403);
  expect(
    (await ask(screenFiles.replace(/.\/$/u, 'x/a.dc.html'), elsewhere)).status,
  ).toBe(403);
  // the seal of one design opens no other
  expect(
    (await ask(`${ screenFiles.replace('/cv/', '/speak/') }a.dc.html`, elsewhere))
      .status,
  ).toBe(403);
  // what he said lies beside the screens, and a link would hand it to them
  symlinkSync('..', join(root, 'cv/screens/up'));
  const isHis = await ask(`${ screenFiles }up/decisions.json`, elsewhere);
  expect(isHis.status).toBe(404);
  const own = await ask(`${ screenFiles }a.dc.html`, elsewhere);
  expect([ own.status, await own.text() ]).toEqual([ 200, '<p id="ask-1"></p>' ]);

  for (const path of [ `${ screenFiles }a.dc.html`, '/screens/cv/a.dc.html' ])
    expect((await ask(path)).headers.get('content-security-policy')).toMatch(
      /^sandbox allow-scripts;/u,
    );
  const typed = await ask('/screens/cv/a.dc.html?calm', {
    'sec-fetch-dest': 'document',
    'sec-fetch-site': 'none',
  });
  const { port } = new URL(origin);
  expect([ typed.status, typed.headers.get('location') ]).toEqual([
    302,
    `http://screens.localhost:${ port }${ screenFiles }a.dc.html?calm`,
  ]);
  // and at that name there is no vellum
  const inTab = async (path: string) => {
    const call = request(`${ origin }${ path }`, {
      headers: { host: `screens.localhost:${ port }` },
    });
    call.end();
    const [ res ] = (await once(call, 'response')) as [IncomingMessage];
    res.resume();

    return res;
  };
  expect((await inTab(designApi('cv'))).statusCode).toBe(404);
  expect((await inTab('/cv')).statusCode).toBe(404);
  expect((await inTab('/screens/cv/a.dc.html')).statusCode).toBe(403);
  const there = await inTab(`${ screenFiles }a.dc.html`);
  expect(there.statusCode).toBe(200);
  expect(there.headers[ 'content-security-policy' ]).toMatch(/^frame-src /u);
});

it('follows every link of a design, whatever its name, and opens nothing outside', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'vellum-outside-'));
  const secret = join(outside, 'secret.html');
  writeFileSync(secret, '<p id="ask-1">SECRET</p>');
  writeFileSync(join(outside, 'canvas.json'), '{"boards":{},"title":"SECRET"}');
  const decision = {
    screen:   'b.html',
    id:       'ask-1',
    kind:     'open',
    question: '?',
  };
  const box = { h: 1, w: 1, x: 0, y: 0 };
  const make = (name: string, links: Record<string, string>) => {
    const dir = join(root, name);
    mkdirSync(join(dir, 'screens'), { recursive: true });
    const files = {
      'decisions.json':      { decisions: [ decision ], screens: 'screens', round: 1 },
      'screens/canvas.json': { boards: { 'b.html': box } },
    };

    for (const [ file, value ] of Object.entries(files))
      if (!(file in links))
        writeFileSync(join(dir, file), JSON.stringify(value));

    for (const [ file, target ] of Object.entries(links))
      symlinkSync(target, join(dir, file));

    return dir;
  };
  const designs = {
    // too long to look up in one piece, and the system follows it all the same
    'out-long': {
      hop:     join(outside, 'made'),
      replies: `${ './'.repeat(490) }hop`,
    },
    'out-slash':     { hop: join(outside, 'made'), replies: 'hop/' },
    'out-decisions': { 'decisions.json': secret },
    'out-screen':    { 'screens/b.html': secret },
    'out-blueprint': { 'screens/canvas.json': join(outside, 'canvas.json') },
    // two steps, and nothing at the end: a write would make it
    'out-dead':      { hop: join(outside, 'made'), replies: 'hop' },
  };

  for (const [ name, links ] of Object.entries(designs)) {
    const dir = make(name, links);
    const read = await fetch(`${ origin }${ designApi(name) }`);
    const text = await read.text();
    expect({ name, status: read.status, text }).toMatchObject({
      name,
      status: 400,
    });
    expect(text).not.toContain('SECRET');
    expect(existsSync(join(dir, 'replies'))).toBe(false);
  }

  // asked of the rule itself: on linux node's own watcher stops at a circle first
  const circle = make('out-circle', { 'decisions.json': 'decisions.json' });
  expect(() => inDesigns(circle, join(circle, 'decisions.json'))).toThrow(
    'ELOOP',
  );

  // a link that stays inside is as good as a file
  make('in-screen', { 'screens/b.html': '../../cv/screens/a.dc.html' });
  const inner = await fetch(`${ origin }${ designApi('in-screen') }`);
  expect(await inner.json()).toMatchObject({ screens: [{ file: 'b.html' }] });

  // so is one to a folder in there that is not made yet: what he says lands at its end
  const shared = make('in-replies', {
    'screens/b.html': '../../cv/screens/a.dc.html',
    replies:          '../cv/shared-replies',
  });
  const answered = await fetch(
    `${ origin }${ designApi('in-replies', 'answer') }`,
    {
      body:    JSON.stringify({ id: 'ask-1', note: 'kept', pick: null }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    },
  );
  expect(answered.status).toBe(200);
  expect(readFileSync(join(shared, 'replies/round-1.jsonl'), 'utf8')).toContain(
    'kept',
  );

  // a line of the comments names a screen by its path: his words are read, that screen is not
  const named = make('out-comment', {});
  writeFileSync(join(named, 'screens/b.html'), readFileSync(secret));
  const post = async (call: string, body: object) => {
    const said = await fetch(`${ origin }${ designApi('out-comment', call) }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });

    return said.json();
  };
  await post('comments', {
    by:     'dima',
    writes: [
      {
        decision: { id: 'ask-1', question: '?', round: 1 },
        screen:   'b.html',
        id:       'k',
        kind:     'open at pin',
        pin:      'ask-1',
        text:     'hi',
      },
    ],
  });
  const said = join(named, 'replies/comments.jsonl');
  writeFileSync(
    said,
    readFileSync(said, 'utf8').replace(
      '"b.html"',
      JSON.stringify(relative(join(named, 'screens'), secret)),
    ),
  );
  expect(await post('comments/read', { by: 'x' })).toMatchObject({
    comments: [{ place: { is: 'moved' } }],
  });

  // the folder of a design that is open already is changed for a link
  const swapped = join(root, 'in-screen');
  renameSync(swapped, join(outside, 'moved'));
  symlinkSync(join(outside, 'moved'), swapped);
  expect((await fetch(`${ origin }${ designApi('in-screen') }`)).status).toBe(404);
  expect(existsSync(join(outside, 'made'))).toBe(false);
});

it('hands out the page with its lock, however its name is written', async () => {
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist/index.html'), 'the page');

  for (const path of [
    '',
    'cv',
    'index.html',
    'index%2ehtml',
    'index.html/',
    'INDEX.HTML',
  ]) {
    const page = await fetch(`${ origin }/${ path }`);
    expect([
      path,
      await page.text(),
      page.headers.get('content-security-policy'),
    ]).toEqual([ path, 'the page', "frame-src 'self'; frame-ancestors 'none'" ]);
  }
});

const PNG = Buffer.from('\x89PNG\r\n\x1A\nrest', 'latin1');
const nameOf = (last: number, kind = 'png') =>
  `00000000-0000-4000-8000-00000000000${ last }.${ kind }`;
const putPicture = (
  name: string,
  body: Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
) =>
  fetch(`${ origin }${ addedPicture('cv', name) }`, {
    body,
    headers: { 'content-type': 'image/png', origin, ...headers },
    method:  'PUT',
  });

it('keeps a picture before the words that name it, and hands it back as its bytes say', async () => {
  const say = async (id: string, name: string, by = 'dima') => {
    const response = await fetch(`${ origin }${ designApi('cv', 'comments') }`, {
      body: JSON.stringify({
        by,
        writes: [
          {
            screen: 'a.dc.html',
            id,
            kind:   'open at pin',
            pin:    'ask-1',
            text:   'first',
          },
          {
            comment:  1,
            id:       `${ id }+`,
            kind:     'reply',
            pictures: [ name ],
            text:     'see',
          },
        ],
      }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });

    return ((await response.json()) as object[])[ 1 ];
  };
  // its words never stand there with nothing behind them
  expect(await say('one', nameOf(1))).toMatchObject({
    why: PICTURE_GONE,
  });

  expect((await putPicture(nameOf(1), PNG)).status).toBe(200);
  // its answer was lost, so it comes again
  expect((await putPicture(nameOf(1), PNG)).status).toBe(200);
  expect(await say('two', nameOf(1))).toEqual({ comment: 1, id: 'two+' });
  const design = await (await fetch(`${ origin }${ designApi('cv') }`)).json();
  expect(design.comments[ 0 ].words.at(-1).pictures).toEqual([ nameOf(1) ]);

  expect(await say('three', nameOf(1), 'designer')).toMatchObject({
    why: 'only dima adds pictures',
  });

  const shown = await fetch(`${ origin }${ addedPicture('cv', nameOf(1)) }`);
  expect(Buffer.from(await shown.arrayBuffer()).equals(PNG)).toBe(true);
  expect(shown.headers.get('content-type')).toBe('image/png');
  expect(shown.headers.get('x-content-type-options')).toBe('nosniff');

  // made a page by somebody since: it is no picture any more
  const file = join(root, 'cv/replies/pictures', nameOf(1));
  writeFileSync(file, '<script>1</script>');
  const turned = await fetch(`${ origin }${ addedPicture('cv', nameOf(1)) }`);
  expect(turned.status).toBe(404);
  writeFileSync(file, PNG);
});

it('changes the pictures of a comment with its words, and leaves them when the new words name none', async () => {
  const reword = async (id: string, pictures?: string[]) => {
    await fetch(`${ origin }${ designApi('cv', 'comments') }`, {
      body: JSON.stringify({
        by:     'dima',
        writes: [{ comment: 1, id, kind: 'reword', pictures, text: id }],
      }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });
    const design = await (await fetch(`${ origin }${ designApi('cv') }`)).json();
    const [{ pictures: now, text }] = design.comments[ 0 ].words;

    return [ text, now ];
  };
  expect(await reword('with', [ nameOf(1) ])).toEqual([ 'with', [ nameOf(1) ]]);
  expect(await reword('kept')).toEqual([ 'kept', [ nameOf(1) ]]);
  expect(await reword('without', [])).toEqual([ 'without', []]);
});

it.each([
  [ 'a page that says it is a png', nameOf(2), '<script>1</script>', {}, 400 ],
  [ 'a drawing with a script in it', nameOf(2), '<svg onload="1"/>', {}, 400 ],
  [
    'another picture under a name that is taken',
    nameOf(1),
    Buffer.concat([ PNG, PNG ]),
    {},
    400,
  ],
  [ 'a way out of the folder', '..%2F..%2Fasks.png', PNG, {}, 400 ],
  [
    'one over 20 MB',
    nameOf(2),
    Buffer.concat([ PNG, Buffer.alloc(MOST_BYTES) ]),
    {},
    400,
  ],
  [ 'one of another site', nameOf(2), PNG, { origin: 'http://evil.test' }, 403 ],
  [
    'one that says it is no picture',
    nameOf(2),
    PNG,
    { 'content-type': 'text/plain' },
    403,
  ],
])(
  'takes no picture that is %s',
  async (_what, name, body, headers, status) => {
    const bytes = typeof body === 'string' ? Buffer.from(body, 'latin1') : body;
    expect((await putPicture(name, bytes, headers)).status).toBe(status);
    expect(readdirSync(join(root, 'cv/replies/pictures'))).toEqual([ nameOf(1) ]);
  },
);

it('puts no picture where a link leads out of the designs folder', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'vellum-outside-'));
  const folder = join(root, 'cv/replies/pictures');
  renameSync(folder, `${ folder }-before`);
  symlinkSync(outside, folder);
  expect((await putPicture(nameOf(3), PNG)).status).toBe(400);
  expect(readdirSync(outside)).toEqual([]);
});
