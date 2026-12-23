/** what an agent wrote, cut into plain words and the links in them; anything that is no http address stays the text it was */
export const linksIn = (text: string): WordPart[] => {
  const parts: WordPart[] = [];
  let from = 0;
  const add = (at: number, end: number, link: Link) => {
    if (at > from) parts.push({ words: text.slice(from, at) });
    parts.push(link);
    from = end;
  };

  for (const found of text.matchAll(START)) {
    const { index } = found;
    // it lies in a link already taken
    if (index < from) continue;
    const [ start, words ] = found;
    const isNamed = words !== undefined;
    // nothing to press
    if (words?.trim() === '') continue;
    const at = isNamed ? index + start.length : index;
    const rest = text.slice(at);
    const address = isNamed ? inBrackets(rest) : bareIn(rest, text[ index - 1 ]);
    const href = address === undefined ? undefined : webAddress(address);
    if (address === undefined || href === undefined) continue;
    if (isNamed)
      add(index, index + start.length + address.length + 1, {
        href,
        words: named(words, href),
      });
    else add(index, index + address.length, { href, words: shortOf(href) });
  }
  if (from < text.length) parts.push({ words: text.slice(from) });

  return parts;
};

/** an agent's words stay; when they name a site that is not the one they lead to, the real one stands before them, where no cut hides it */
const named = (said: string, href: string) => {
  // a mark that turns the reading way round would turn the site beside them too
  const words = said.replaceAll(TURNS, '').trim();
  const { host, hostname } = new URL(href);

  return sitesIn(words).every((site) =>
    [ host, hostname ].map(bareSite).includes(site),
  )
    ? words
    : `(${ bareSite(host) }) ${ words }`;
};
const TURNS = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

/** every site that words name as he reads them: with no mark he can't see, and with whatever looks like a dot as one */
const sitesIn = (words: string) =>
  words
    .replaceAll(THIN_BY_DOT, '')
    .normalize('NFKC')
    .replaceAll(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
    // letters of far alphabets that are dots to the eye
    .replaceAll(/[ꓸꞏ]/gu, '·')
    .replaceAll(BY_DOT, '')
    .replaceAll(/\s\.(?=\p{L}{2})/gu, '.')
    .replaceAll(BETWEEN, (run) => (/^\p{M}+$/u.test(run) ? run : '.'))
    .split(/[^\p{L}\p{N}\p{M}_.:-]+|\.{2,}|:(?!\d)/u)
    .map((name) => name.replaceAll(/^[_.:-]+|(?<![_.:-])[_.:-]+$/gu, ''))
    .filter((name) => IS_SITE.test(name) && !NO_SITE.test(name))
    .map((name) => bareSite(URL.parse(`http://${ name }`)?.host ?? name));
const THIN_BY_DOT =
  /[\u2000-\u200A\u202F\u205F](?=\p{Po})|(?<=\p{Po})[\u2000-\u200A\u202F\u205F]/gu;
/** a mark that is no letter and parts no sentence: right by a dot it is drawn on it, between two letters it is read as one */
const ODD = String.raw`[^\p{L}\p{ASCII}«»„“”‘’…‥—–、，；：！？،؛]`;
const BY_DOT = new RegExp(`(?<!${ ODD })${ ODD }+(?=\\.)|(?<=\\.)${ ODD }+`, 'gu');
const BETWEEN = new RegExp(String.raw`(?<=[\p{L}\d])${ ODD }+(?=\p{L}{2})`, 'gu');
const IS_SITE =
  /^localhost(?::\d+)?$|^\d+(?:\.\d+){3}(?::\d+)?$|\.\p{L}[\p{L}\p{N}\p{M}-]+(?::\d+)?$/iu;
/** no site ends in one of these */
const NO_SITE =
  /\.(?:css|csv|env|gif|go|html?|jpe?g|jsonl?|jsx?|log|mjs|mp4|pdf|png|sql|svg|swift|toml|tsx?|txt|vue|webp|woff2?|ya?ml)(?::\d+)?$/iu;
const bareSite = (host: string) => host.replace(/^www\./u, '');

export const beginsWithLink = (text: string) =>
  linksIn(text)[ 0 ]?.href !== undefined;

/** the same as he sees it, where no link can stand */
export const plainWords = (text: string) =>
  linksIn(text)
    .map(({ words }) => words)
    .join('');

/**
 * A site with no `http` before it. A port says that it is one, and so does an ending no file has: `ask.tsx:136`,
 * `try.html` and `e.g.` are none. An ending that a file or a sentence may have too needs a way behind it: `claude.ai/code`.
 */
const NAME = String.raw`(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+`;
const PORT = String.raw`(?::\d{2,5})`;
const SITE = [
  String.raw`(?:localhost|127\.0\.0\.1|\[::1\])${ PORT }`,
  String.raw`\d{1,3}(?:\.\d{1,3}){3}${ PORT }`,
  String.raw`${ NAME }vercel\.app${ PORT }?`,
  String.raw`www\.${ NAME }[a-z]{2,}${ PORT }?`,
  String.raw`${ NAME }(?:com|org|net|ua|uk|eu|edu|gov)${ PORT }?`,
  String.raw`${ NAME }(?:ai|be|cc|co|de|design|dev|gg|io|is|it|me|tv|us|xyz)(?:${ PORT }|(?=\/[^\s]))`,
].join('|');
/** it ends there: no longer name, no mail address, no second dot of a file's name */
const SITE_END = String.raw`(?![\p{L}\p{N}-]|_[\p{L}\p{N}_]|\.[\p{L}\p{N}_]|:\d|[\w.+-]*@)`;

/** `[words](`, or where a bare address begins; one that goes on from a word, a path or a mail address is none */
const START = new RegExp(
  String.raw`\[([^[\]\n]+)\]\(|(?<![\p{L}\p{N}])https?:\/\/|(?<![\p{L}\p{N}@/.:-]|[\p{L}\p{N}]_)(?:${ SITE })${ SITE_END }`,
  'giu',
);
const BARE_SITE = new RegExp(`^(?:${ SITE })${ SITE_END }`, 'iu');

/** up to the bracket that closes the link: an address may hold pairs of its own */
const inBrackets = (rest: string) => {
  let depth = 1;

  for (const { 0: letter, index } of rest.matchAll(/[()\s]/gu)) {
    if (letter !== '(' && letter !== ')') return undefined;
    depth += letter === '(' ? 1 : -1;
    if (depth === 0) return rest.slice(0, index);
    // no address holds that many
    if (depth > DEEPEST) return undefined;
  }

  return undefined;
};

/**
 * An address in a sentence ends before the sentence's own marks, before a bracket it did not open, before the next
 * address, and before a mark no address is written with: a dash, a quote. One set apart, `_https://…_`, ends before that mark.
 */
const bareIn = (rest: string, before = '') => {
  const run = /^[^\s<>"`]+/u.exec(rest)?.[ 0 ] ?? '';
  const address = run.slice(0, STOP.exec(run)?.index);
  let end = address.length;
  const open = { '(': 0, '[': 0 };

  for (const { 0: mark, index } of address.matchAll(/[()[\]]/gu)) {
    if (mark === '(' || mark === '[') open[ mark ] += 1;
    else if (open[ mark === ')' ? '(' : '[' ] === 0) {
      end = index;
      break;
    } else open[ mark === ')' ? '(' : '[' ] -= 1;
  }

  const hasWay = WAY.test(address);

  while (
    end > 0 &&
    (".,;:!?'*|–".includes(address[ end - 1 ] ?? '') ||
      ('_~'.includes(before) && before !== '' && address[ end - 1 ] === before) ||
      // no site ends in it
      (!hasWay && address[ end - 1 ] === '_'))
  )
    end -= 1;

  return address.slice(0, end);
};
const STOP =
  /(?<![,;.|])[,;.|]+https?:\/\/|'(?=[,\]])|[\p{Pi}\p{Pf}„‚…—、。，；\u2190-\u21FF]/iu;
const WAY = /^(?:https?:\/\/)?[^/?#]*[/?#]/iu;

const webAddress = (address: string) => {
  if (/^https?:\/\//iu.test(address)) return URL.parse(address)?.href;

  return BARE_SITE.test(address)
    ? URL.parse(`http://${ address }`)?.href
    : undefined;
};

/** a way in another alphabet in its own letters, unless they could play a trick: a space, or a mark nobody sees */
const readable = ({ hash, host, pathname, search }: URL) => {
  const asIs = { hash, host, pathname, search };
  try {
    const read = {
      hash:     decodeURI(hash),
      host,
      pathname: decodeURI(pathname),
      search:   decodeURI(search),
    };

    return /[\p{C}\p{Z}\p{M}]/u.test(Object.values(read).join(''))
      ? asIs
      : read;
  } catch {
    return asIs;
  }
};

/** the site and the end of the way, the middle left out: two pages of one site stay apart */
const shortOf = (href: string) => {
  const { hash, host, pathname, search } = readable(new URL(href));
  const site = bareSite(host);
  const way = pathname === '/' && search + hash === '' ? '' : pathname;
  const whole = site + way + search + hash;
  if (whole.length <= SHORT) return whole;
  const steps = way.split('/').filter(Boolean);
  let end = `/${ steps.pop() ?? '' }${ way.endsWith('/') && way !== '/' ? '/' : '' }${ search }${ hash }`;
  if (end.length > LAST)
    end = `${ end.slice(0, LAST / 2) }…${ end.slice(-LAST / 2) }`;

  while (steps.length > 0) {
    const more = `/${ steps.at(-1) }${ end }`;
    if (site.length + 2 + more.length > SHORT) break;
    end = more;
    steps.pop();
  }

  const short = steps.length > 0 ? `${ site }/…${ end }` : site + end;

  // three letters less are no gain
  return short.length > whole.length - 4 ? whole : short;
};
/** brackets inside brackets: past this it is no address, so a text full of open ones takes no time */
const DEEPEST = 5;
const SHORT = 32;
/** a page's own name stays whole up to this: it is what tells two of them apart */
const LAST = 26;

interface Link {
  /** the whole address; with it the words are a link */
  href:  string;
  words: string;
}
export type WordPart = Link | { href?: undefined; words: string };
