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
    const rest = text.slice(isNamed ? index + start.length : index);
    const address = isNamed ? inBrackets(rest) : bareIn(rest);
    const href = address === undefined ? undefined : webAddress(address);
    if (address === undefined || href === undefined) continue;
    if (isNamed)
      add(index, index + start.length + address.length + 1, {
        href,
        words: words.trim(),
      });
    else add(index, index + address.length, { href, words: shortOf(href) });
  }
  if (from < text.length) parts.push({ words: text.slice(from) });

  return parts;
};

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
const SITE = [
  String.raw`(?:localhost|127\.0\.0\.1|\[::1\]):\d{2,5}`,
  String.raw`${ NAME }(?:com|org|net|dev|io|me|ua|uk|eu|de|edu|gov)(?::\d{2,5})?`,
  String.raw`${ NAME }(?:ai|app|be|cc|co|design|gg|is|it|page|sh|so|tv|us|xyz)(?::\d{2,5})?(?=\/[^\s])`,
].join('|');
/** it ends there: no longer name, no mail address, no second dot of a file's name */
const SITE_END = String.raw`(?![\w@-]|\.\w|:\d)`;

/** `[words](`, or where a bare address begins; one that goes on from a word, a path or a mail address is none */
const START = new RegExp(
  String.raw`\[([^[\]\n]+)\]\(|\bhttps?:\/\/|(?<![\w@/.:-])(?:${ SITE })${ SITE_END }`,
  'giu',
);
const BARE_SITE = new RegExp(`^(?:${ SITE })${ SITE_END }`, 'iu');

/** up to the bracket that closes the link: an address may hold pairs of its own */
const inBrackets = (rest: string) => {
  let depth = 1;

  for (const [ at, letter ] of [ ...rest.matchAll(/[()\s]/gu) ].map(
    (one) => [ one.index, one[ 0 ] ] as const,
  )) {
    if (letter !== '(' && letter !== ')') return undefined;
    depth += letter === '(' ? 1 : -1;
    if (depth === 0) return rest.slice(0, at);
  }

  return undefined;
};

/** an address in a sentence ends before the sentence's own marks, and before a bracket it did not open */
const bareIn = (rest: string) => {
  let address = /^[^\s<>«»"“”]+/u.exec(rest)?.[ 0 ] ?? '';

  for (;;) {
    const isOpened = address.split('(').length >= address.split(')').length;
    const cut = address.replace(
      isOpened ? /[.,;:!?'*\]…]$/u : /[.,;:!?'*\]…)]$/u,
      '',
    );
    if (cut === address) return address;
    address = cut;
  }
};

const webAddress = (address: string) => {
  if (/^https?:\/\//iu.test(address)) return URL.parse(address)?.href;

  return BARE_SITE.test(address)
    ? URL.parse(`http://${ address }`)?.href
    : undefined;
};

/** the site and the end of the way, the middle left out: two pages of one site stay apart */
const shortOf = (href: string) => {
  const { hash, host, pathname, search } = new URL(href);
  const site = host.replace(/^www\./u, '');
  const way = pathname === '/' && search + hash === '' ? '' : pathname;
  const whole = site + way + search + hash;
  if (whole.length <= SHORT) return whole;
  const steps = way.split('/').filter(Boolean);
  let end = `/${ steps.pop() ?? '' }${ way.endsWith('/') && way !== '/' ? '/' : '' }${ search }${ hash }`;
  const room = Math.max(SHORT - site.length - 2, 14);
  if (end.length > room)
    end = `${ end.slice(0, Math.ceil(room / 2)) }…${ end.slice(-Math.floor(room / 2)) }`;

  while (steps.length > 0) {
    const more = `/${ steps.at(-1) }${ end }`;
    if (more.length > room) break;
    end = more;
    steps.pop();
  }

  const short = steps.length > 0 ? `${ site }/…${ end }` : site + end;

  // three letters less are no gain
  return short.length > whole.length - 4 ? whole : short;
};
const SHORT = 32;

interface Link {
  /** the whole address; with it the words are a link */
  href:  string;
  words: string;
}
export type WordPart = Link | { href?: undefined; words: string };
