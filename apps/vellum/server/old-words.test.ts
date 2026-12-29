import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const app = join(import.meta.dirname, '..');
const LIST = 'server/old-words-kept.txt';
/** the files of the build before, and what reads them, say the old names on purpose */
const notRead =
  /^(?:server\/old-names\/|wire\/old-names|server\/old-words|\.claude\/skills\/vellum-verify\/probes\/blueprint-old-names)/u;

const OLD = [
  /canvas|job|(?<!key|clip)board|loupe/giu,
  // «ask» is read as a word of its own in a name: `readAsks`, `asks.json`, `/ask/`, «an ask». «asked», «asking» and «asker» are no name of a
  // decision, and an id, `ask-28`, is right for good
  /(?<![A-Za-z])ask(?!-(?:\d|[$<N]|n\b))s?(?![a-z])|(?<![A-Z])Asks?(?![a-z])|(?<![A-Za-z])ASKS?(?![A-Z])/gu,
];
const wordsIn = (line: string) =>
  OLD.flatMap((words) => [ ...line.matchAll(words) ]).map((hit) => ({
    from: hit.index,
    to:   hit.index + hit[ 0 ].length,
    word: hit[ 0 ],
  }));

/** the list has a reason a block, then a file and the words around the old one: a place moves with its text, never by its number */
const keptOf = (list: string) =>
  list
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => {
      const cut = line.indexOf(': ');

      return { file: line.slice(0, cut), line, words: line.slice(cut + 2) };
    });

const isPartOfWord = (char: string | undefined) =>
  char !== undefined && /\w/u.test(char);

const spansOf = (line: string, words: string) => {
  const spans: { from: number; to: number }[] = [];

  for (
    let from = line.indexOf(words);
    from !== -1;
    from = line.indexOf(words, from + 1)
  ) {
    const to = from + words.length;
    if (!isPartOfWord(line[ from - 1 ]) && !isPartOfWord(line[ to ]))
      spans.push({ from, to });
  }

  return spans;
};

/** the old words no place on the list holds, and the places on it that hold none any more */
const readWords = (files: Map<string, string>, list: string) => {
  const kept = keptOf(list);
  const used = new Set<string>();
  const old: string[] = [];

  for (const [ file, text ] of files) {
    const here = kept.filter((place) => place.file === file);
    [ file, ...text.split('\n') ].forEach((line, number) => {
      const hits = wordsIn(line);
      if (hits.length === 0) return;
      const spans = here.flatMap((place) =>
        spansOf(line, place.words).map((span) => ({
          ...span,
          line: place.line,
        })),
      );

      for (const hit of hits) {
        const by = spans.filter(
          (span) => span.from <= hit.from && hit.to <= span.to,
        );

        for (const span of by) used.add(span.line);
        if (by.length === 0)
          old.push(`${ file }:${ number } «${ hit.word }» in: ${ line.trim() }`);
      }
    });
  }

  return {
    gone: kept.map((place) => place.line).filter((line) => !used.has(line)),
    old,
  };
};

const filesOfApp = () => {
  // inside a commit's hook git hands its own folder on, and would list another place
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([ name ]) => !name.startsWith('GIT_')),
  );
  const names = execFileSync(
    'git',
    [ 'ls-files', '-z', '--cached', '--others', '--exclude-standard' ],
    { cwd: app, encoding: 'utf-8', env },
  ).split('\0');
  const files = new Map<string, string>();

  for (const name of new Set(names)) {
    if (name === '' || notRead.test(name)) continue;
    try {
      files.set(name, readFileSync(join(app, name), 'utf-8'));
    } catch (error) {
      // deleted, and not committed yet
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  return files;
};

it('says blueprint, design, screen, lens and decision: an old word stands only where the list keeps it', () => {
  const files = filesOfApp();
  expect(files.size).toBeGreaterThan(200);
  expect(
    readWords(files, readFileSync(join(app, LIST), 'utf-8')),
    `the words are in GLOSSARY.md; an old one that is right in its place goes on ${ LIST }`,
  ).toEqual({ gone: [], old: [] });
});

it('sees an old word in a comment, a name and a string, and beside a kept one', () => {
  const list = '# the surface\nsrc/a.ts: on the canvas, so\nsrc/a.ts: toCanvas';
  const kept = '// it lies on the canvas, so\nview.toCanvas(at)';
  const read = (text: string, file = 'src/a.ts') =>
    readWords(
      new Map([
        [ 'src/a.ts', kept ],
        [ file, text ],
      ]),
      list,
    ).old;
  expect(read(`${ kept }\nconst keyboard = clipboard;`)).toEqual([]);

  for (const planted of [
    '// opens a canvas',
    'const lastJobs = 1;',
    "say('no such Board')",
    'LOUPE_PORT',
    'goToCanvas(at)',
  ])
    expect(read(`${ kept }\n${ planted }`), planted).toHaveLength(1);
  expect(
    read('// it lies on the canvas, so the canvas is saved\nview.toCanvas(at)'),
  ).toHaveLength(1);
  expect(read('', 'src/board-list.ts')).toHaveLength(1);

  for (const planted of [
    '// opens an ask',
    'the asks of this round',
    'const open = readAsks(design);',
    "join(design, 'asks.json')",
    '/speak/ask/2',
    '<li data-ask={id}>',
    'askPath(design, id)',
    'ASK_PREFIX',
    'type AskView',
  ])
    expect(read(planted, 'src/b.ts'), planted).toHaveLength(1);
  expect(
    read(
      '// asked by a task, the asker of ask-28 is asking <ask-N>',
      'src/b.ts',
    ),
  ).toEqual([]);
  // another file's place keeps nothing here
  expect(read('// on the canvas, so', 'src/b.ts')).toHaveLength(1);
  expect(readWords(new Map([[ 'src/a.ts', 'toCanvas' ]]), list).gone).toEqual([
    'src/a.ts: on the canvas, so',
  ]);
});
