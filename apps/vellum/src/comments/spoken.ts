import type { Address, CommentWord } from '../../wire/index.ts';
import { plainWords } from '@/words';

/** an element as he would call it: «stop button in header», never «header › svg» */
export const spokenName = ({ kind, label, path, spoken, text }: Address) => {
  // a part of a blueprint has no tag, and the server says it whole
  if (kind === '' && spoken) return plainWords(spoken);
  // a part with much in it has no name in its words: its place says more
  const isGlued = label === '' && !READS.has(kind) && text.length > GLUED;
  const words = isGlued ? '' : shortOf(label || spoken || text);
  const what = WORD[ kind ] ?? (/^h[1-6]$/u.test(kind) ? 'heading' : '');
  const isNamed = what === '' || words.toLowerCase().split(' ').includes(what);
  const thing = words
    ? `${ words }${ isNamed ? '' : ` ${ what }` }`
    : what || (path.name ? 'a part' : 'a part of the screen');
  const place = PLACE[ path.name ] ?? shortOf(path.name);
  // «voice: Jessica», and in it «Jessica»: one name is enough
  if (words !== '' && (place === words || place.endsWith(`: ${ words }`)))
    return place;

  if (thing === 'a part') return `a part of ${ place }`;

  return place ? `${ thing } in ${ place }` : thing;
};

/** «stopF5» is a word and the key beside it */
const shortOf = (words: string) => {
  const apart = plainWords(words).replaceAll(/(\p{Ll})(?=\p{Lu}\d)/gu, '$1 ');

  return apart.length > LONG ? `${ apart.slice(0, LONG).trim() }…` : apart;
};
const LONG = 40;
const GLUED = 24;
/** what holds one run of words */
const READS = new Set(
  'a b blockquote button code em h1 h2 h3 h4 h5 h6 i label li p strong td th'.split(
    ' ',
  ),
);

const WORD: Readonly<Record<string, string>> = {
  a:        'link',
  button:   'button',
  canvas:   'picture',
  img:      'picture',
  input:    'field',
  path:     'icon',
  select:   'list',
  svg:      'icon',
  textarea: 'field',
};

/** a part with no name of its own is called by its tag, and nobody says «aside» */
const PLACE: Readonly<Record<string, string>> = {
  aside: 'side panel',
  nav:   'menu',
};

/** an agent as the page calls it, everywhere */
export const agentName = (by: string) =>
  by === 'designer' ? 'the designer' : by;

export const agentNames = (all: readonly string[]) =>
  [ ...new Set(all) ].map(agentName).join(' and ');

/** who said it, to him */
export const nameOf = (by: string) => (by === 'dima' ? 'you' : agentName(by));

/** what he or an agent did with that word, beside what it says; empty when it only says something */
export const didOf = ({ isAnswer, kind, mark }: CommentWord) => {
  if (mark === 'tick' && isAnswer) return 'answered';

  return mark ? MARKED[ mark ] : DID[ kind ];
};
const MARKED = {
  off:    'took the answer back',
  replay: 'asked for another round',
  tick:   'ticked it',
} as const;
const DID = {
  open:    '',
  remove:  'took it back',
  reopen:  'opened it again',
  reply:   '',
  resolve: 'resolved it',
} as const;

/** what an agent reads when he added a picture and typed nothing */
export const PICTURE_ALONE = 'see the picture';

/** what he typed himself */
export const typedIn = (said: {
  pictures?: readonly string[] | undefined;
  text:      string;
}) => (said.pictures?.length && said.text === PICTURE_ALONE ? '' : said.text);
