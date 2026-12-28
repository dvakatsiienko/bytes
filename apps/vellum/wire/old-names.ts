/**
 * The names that files and browsers of earlier builds hold, and the ones they
 * have now: the one place that knows both. A file under either name is read;
 * nothing here writes one. Only names of ours are turned, never his own words.
 */

/** which words the code says in their new form by now */
const isSwapped = { board: false, canvas: false, job: false };

const words = {
  board:  { now: 'screen', old: 'board' },
  canvas: { now: 'blueprint', old: 'canvas' },
  job:    { now: 'design', old: 'job' },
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
    at:          /^spoken$/u,
    before:      '^a ',
    isOfDrawing: true,
    word:        'board',
  },
  { after: '$', before: '^', word: 'job' },
  // a line of his is kept by its drawing: `canvas/map/reply/1`
  { after: '(?:/|$)', before: '^', word: 'canvas' },
  { after: '/', at: /^(?:design|job)$/u, before: '^', word: 'canvas' },
  { after: '/', at: /^path$/u, before: '^/', word: 'canvas' },
  {
    after:  '(?:,|$)',
    at:     /^(?:called|name|spoken)$/u,
    before: '^(?:an )?empty spot of the ',
    word:   'canvas',
  },
];

/** a stored json, or a line of a log, with each name of ours as the code says it; everything else stays letter for letter */
export const inOurNames = (text: string) =>
  turned(text, (word) => isSwapped[ word ]);

/** the same for the build before the names changed, which reads no other */
export const inOldNames = (text: string) => turned(text, () => false);

/** a name that is a key of its own in a browser's store */
export const nameInOurs = (name: string) =>
  turnedAt(
    undefined,
    name,
    turnsTo((word) => isSwapped[ word ]),
  );

const turned = (text: string, isNow: (word: Word) => boolean) => {
  const turns = turnsTo(isNow);
  if (!turns.some(({ from }) => text.includes(from))) return text;
  const isDrawing = text.includes('"spot":');
  const here = turns.filter(({ isOfDrawing }) => isDrawing || !isOfDrawing);
  let key: { end: number; name: string } | undefined;

  return text.replaceAll(
    /"(?<said>[^"\\]*(?:\\.[^"\\]*)*)"(?<colon>\s*:\s*)?/gu,
    (token: string, said: string, colon: string | undefined, start: number) => {
      const at = key?.end === start ? key.name : undefined;
      key = undefined;
      if (colon !== undefined) {
        key = { end: start + token.length, name: said };

        return `"${ turnedAt(undefined, said, here) }"${ colon }`;
      }

      return at === undefined ? token : `"${ turnedAt(at, said, here) }"`;
    },
  );
};

const turnedAt = (
  at: string | undefined,
  said: string,
  turns: readonly Turn[],
) =>
  turns
    .filter((turn) =>
      at === undefined ? turn.at === undefined : turn.at?.test(at),
    )
    .reduce((name, { is, to }) => name.replace(is, to), said);

const turnsTo = (isNow: (word: Word) => boolean): readonly Turn[] =>
  places.map(({ after, before, word, ...place }) => {
    const { now, old } = words[ word ];
    const [ from, to ] = isNow(word) ? [ old, now ] : [ now, old ];

    return {
      ...place,
      from,
      is: new RegExp(`(?<=${ before })${ from }(?=${ after })`, 'u'),
      to,
    };
  });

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

type Word = 'board' | 'canvas' | 'job';

interface Place {
  after:        string;
  at?:          RegExp;
  before:       string;
  /** said so of a drawing alone: a design's element may be called the same */
  isOfDrawing?: true;
  word:         Word;
}

interface Turn {
  at?:          RegExp;
  from:         string;
  is:           RegExp;
  isOfDrawing?: true;
  to:           string;
}
