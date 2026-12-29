/**
 * The names that files and browsers of earlier builds hold, and the ones they
 * have now: the one place that knows both. A file under either name is read, and
 * written under the new one. A browser is shared with tabs of the build before, so
 * its stores are written as that one reads them, till the old names go.
 * Only names of ours are turned, never his own words.
 */

import { stringEnd } from './string-end.ts';

/** which words the code says in their new form by now */
const isSwapped = { board: true, canvas: true, decision: true, job: true };

const words = {
  board:    { now: 'screen', old: 'board' },
  canvas:   { now: 'blueprint', old: 'canvas' },
  decision: { now: 'decision', old: 'ask' },
  job:      { now: 'design', old: 'job' },
} as const satisfies Record<Word, { now: string; old: string }>;

/** where in a stored json a word is a name: the key a string stands at, none for a key itself, and what is around the word in it */
const places: readonly Place[] = [
  { after: 's?$', before: '^', word: 'board' },
  { after: '$', at: /^kind$/u, before: '^', word: 'board' },
  {
    after:  '/',
    at:     /^path$/u,
    before: '^/(?!canvas/|blueprint/)[^/]+/',
    word:   'board',
  },
  { after: ': ', at: /^name$/u, before: '^', isOfDrawing: true, word: 'board' },
  {
    after:       ' with no words$',
    at:          /^(?:called|spoken)$/u,
    before:      '^a ',
    isOfDrawing: true,
    word:        'board',
  },
  { after: '$', before: '^', word: 'job' },
  // his own words hold it often, and a text that has it in no such place is not read whole
  { after: '$', before: '^', seenAs: '"', word: 'decision' },
  // a comment that asks him has the same key with no list behind it
  { after: 's$', before: '^', isOfList: true, seenAs: '"', word: 'decision' },
  {
    after:  String.raw`/\d+(?:/|$)`,
    at:     /^path$/u,
    before: '^/(?!canvas/|blueprint/)[^/]+/',
    seenAs: '/',
    word:   'decision',
  },
  // a line of his is kept by its drawing: `canvas/map/reply/1`
  { after: '(?:/|$)', before: '^', word: 'canvas' },
  { after: '/', at: /^(?:design|job)$/u, before: '^', word: 'canvas' },
  { after: '(?:/|$)', at: /^path$/u, before: '^/', word: 'canvas' },
  {
    after:  '(?:,|$)',
    at:     /^(?:called|name|spoken)$/u,
    before: '^(?:an )?empty spot of the ',
    word:   'canvas',
  },
];

/** a stored json, or a line of a log, with each name of ours as the code says it; everything else stays letter for letter */
export const inOurNames = (text: string) => turned(text, toOurs);

/** the same for the build before pr 303, which reads no other. It is the way back of that change alone: a designer's field called `decision` stays his */
export const inOldNames = (text: string) => turned(text, toOld);

/** a name that is a key of its own in a browser's store begins with a design or with the home of a blueprint: only the home is ours, for a design may be called `boards` */
export const nameInOurs = (name: string) =>
  name.replace(/^canvas(?=\/)/u, 'blueprint');
/** the same as the build before calls it */
export const nameInOld = (name: string) =>
  name.replace(/^blueprint(?=\/)/u, 'canvas');

/** a place in the page: an old link leads to the new address for good */
export const pathInOurs = (path: string) => inOursAt('path', path);

/** the kind of a part, as a parts file or a call says it */
export const kindInOurs = (kind: string) => inOursAt('kind', kind);

const inOursAt = (at: string | undefined, said: string) =>
  turnedAt(at, said, toOurs);

/** the address of a request: a page of the build before may still send what he pressed in it, and an old link to a screen's file leads to it. What that page reads it can't show any more, so it is told that nothing is there */
export const addressInOurs = (address: string, isRead: boolean) =>
  isRead
    ? address.replace(/^\/boards(?=\/)/u, '/screens')
    : address
        .replace(/^\/api\/canvases(?=[/?]|$)/u, '/api/blueprints')
        .replace(/^\/api\/jobs(?=\/)/u, '/api/designs');

/** where the server is told of its designs, by the name of before */
export const OLD_ENV = 'VELLUM_JOBS';

/** the verb the command had for blueprints, and what stood behind it */
export const OLD_VERB = 'canvas';
export const argsInOurs = (args: readonly string[]) => {
  const [ name, verb, kind, ...rest ] = args;
  // behind it all is his own words
  const flags = args.includes('--') ? args.indexOf('--') : args.length;

  return [
    name,
    verb,
    verb === 'add' && kind !== undefined ? kindInOurs(kind) : kind,
    ...rest,
  ].flatMap((arg, index) =>
    arg === undefined
      ? []
      : [ arg === '--board' && index < flags ? '--screen' : arg ],
  );
};

const turned = (text: string, turns: readonly Turn[]) => {
  if (!turns.some(({ seenAs }) => text.includes(seenAs))) return text;
  const isDrawing = text.includes('"spot":');
  const here = turns.filter(({ isOfDrawing }) => isDrawing || !isOfDrawing);
  const listed = namesInLists(text, here);
  const said: string[] = [];
  let key: { end: number; name: string } | undefined;
  let done = 0;

  for (
    let start = listed.indexOf('"');
    start >= 0;
    start = listed.indexOf('"', done)
  ) {
    const { end, isClosed } = stringEnd(listed, start);
    said.push(listed.slice(done, start));
    done = end;
    const words = listed.slice(start + 1, end - 1);
    COLON.lastIndex = end;
    const colon = isClosed ? COLON.exec(listed)?.[ 0 ] : undefined;
    if (!isClosed) said.push(listed.slice(start, end));
    else if (colon !== undefined) {
      done = end + colon.length;
      said.push(
        `"${ turnedAt(undefined, words, here, listed[ done ] === '[') }"${ colon }`,
      );
      key = { end: done, name: words };
      continue;
    } else
      said.push(
        key?.end === start
          ? `"${ turnedAt(key.name, words, here) }"`
          : listed.slice(start, end),
      );
    key = undefined;
  }
  said.push(listed.slice(done));

  return said.join('');
};
const COLON = /\s*:\s*/uy;

/** what a hand changed in a part is told by the names of its fields, in a list */
const namesInLists = (text: string, turns: readonly Turn[]) => {
  // behind the last `]` no list ends, and each one there would be searched to the end of the text
  const end = text.lastIndexOf(']') + 1;

  return (
    text
      .slice(0, end)
      .replaceAll(/(?<="fields":\[)[^\]]*(?=\])/gu, (list) =>
        list.replaceAll(/[a-z]+/giu, (name) =>
          turnedAt(undefined, name, turns),
        ),
      ) + text.slice(end)
  );
};

const turnedAt = (
  at: string | undefined,
  said: string,
  turns: readonly Turn[],
  /** it is the key of a list */
  isOfList = false,
) =>
  turns
    .filter(
      (turn) =>
        (at === undefined ? turn.at === undefined : turn.at?.test(at)) &&
        (isOfList || !turn.isOfList),
    )
    .reduce((name, { is, to }) => name.replace(is, to), said);

const turnsTo = (
  isNow: (word: Word) => boolean,
  of: readonly Word[] = [ 'board', 'canvas', 'decision', 'job' ],
): readonly Turn[] =>
  places
    .filter(({ word }) => of.includes(word))
    .map(({ after, before, seenAs = '', word, ...place }) => {
      const { now, old } = words[ word ];
      const [ from, to ] = isNow(word) ? [ old, now ] : [ now, old ];

      return {
        ...place,
        is:     new RegExp(`(?<=${ before })${ from }(?=${ after })`, 'u'),
        seenAs: seenAs + from,
        to,
      };
    });

const toOurs = turnsTo((word) => isSwapped[ word ]);
const toOld = turnsTo(() => false, [ 'board', 'canvas', 'job' ]);

const bothWays = (word: Word, old: string, now: string) =>
  isSwapped[ word ] ? ([ now, old ] as const) : ([ old, now ] as const);

/** what each is called on disk, the name the code gives it first */
export const DRAWING_ENDINGS = bothWays(
  'canvas',
  '.canvas.json',
  '.blueprint.json',
);
export const STORE_FOLDERS = bothWays('canvas', 'canvases', 'blueprints');
export const PICTURE_FOLDERS = bothWays('board', 'boards', 'screens');

/** the folder the designs lie in, by its name in the studio; both are read */
export const DESIGN_FOLDERS = bothWays('job', 'jobs', 'designs');
/** the designer's list of what he decides */
export const DECISION_FILES = bothWays(
  'decision',
  'asks.json',
  'decisions.json',
);

type Word = 'board' | 'canvas' | 'decision' | 'job';

interface Place {
  after:        string;
  at?:          RegExp;
  before:       string;
  /** said so of a drawing alone: a design's element may be called the same */
  isOfDrawing?: true;
  /** the key of a list alone */
  isOfList?:    true;
  /** what stands right before it wherever it is a name */
  seenAs?:      string;
  word:         Word;
}

interface Turn {
  at?:          RegExp;
  is:           RegExp;
  isOfDrawing?: true;
  isOfList?:    true;
  /** a text without it holds none */
  seenAs:       string;
  to:           string;
}
