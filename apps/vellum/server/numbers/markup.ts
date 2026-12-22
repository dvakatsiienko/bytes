import type { Part } from '../../wire/index.ts';
import { NAMING, NUMBER } from '../../wire/index.ts';

/**
 * Reads a board's file as a tree of the elements it draws, each with the place
 * of its tag in the text. Only what a number needs: the tags, their few naming
 * attributes and the words between them.
 */
export const readMarkup = (html: string): Markup => {
  const body: Part = {
    attrs:    {},
    children: [],
    parent:   null,
    tag:      'body',
    text:     '',
  };
  const tags: Tag[] = [];
  const open: Part[] = [ body ];
  const say = (words: string) => {
    for (const part of open) part.text += words;
  };
  const tagOf = new Map<Part, Tag>();
  /** `place` is where the text of what closes ends; its own closing tag, when it has one, ends at `end` */
  const close = (
    name: string,
    stopAt: ReadonlySet<string>,
    place: number,
    end = place,
  ) => {
    const index = open.findLastIndex((part) => part.tag === name);
    const stop = open.findLastIndex((part) => stopAt.has(part.tag));
    if (index <= 0 || index <= stop) return;

    for (const part of open.splice(index)) {
      const tag = tagOf.get(part);
      if (tag) tag.end = part.tag === name ? end : place;
    }
  };
  let at = bodyAt(html);

  while (at < html.length) {
    const next = html.indexOf('<', at);
    if (next === -1) {
      say(html.slice(at));
      break;
    }
    say(html.slice(at, next));
    if (html.startsWith('<!--', next)) {
      at = after(html, '-->', next + 4);
      continue;
    }
    TAG_START.lastIndex = next;
    const start = TAG_START.exec(html)?.groups;
    if (!start?.name) {
      // `<!doctype …>`, or a `<` that is only a character
      const isMark = /[!?/]/u.test(html[ next + 1 ] ?? '');
      if (!isMark) say('<');
      at = isMark ? after(html, '>', next + 1) : next + 1;
      continue;
    }
    const tag = start.name.toLowerCase();
    if (start.slash) {
      at = after(html, '>', next + 1);
      close(tag, new Set(), next, at);
      continue;
    }
    const nameEnd = next + 1 + start.name.length;
    const { attrs, end, hasSlash, number } = readAttributes(html, nameEnd);
    // `<div/>` closes nothing, `<path/>` does
    const isDrawing = tag === 'svg' || open.some((one) => one.tag === 'svg');
    const isClosed = hasSlash && isDrawing;
    at = end;
    if (NOT_DRAWN.has(tag)) {
      at = skipTo(html, tag, end);
      continue;
    }
    if (isOnlyWrapping(tag)) continue;
    const ended = ENDS.find(([ opener ]) => opener.has(tag));
    if (ended) for (const name of ended[ 1 ]) close(name, ended[ 2 ], next);
    const parent = open.at(-1) ?? body;
    const part: Part = {
      attrs,
      children: [],
      number:   number?.value,
      parent,
      tag,
      text:     '',
    };
    parent.children.push(part);
    // a line inside a drawing is the drawing
    if (!UNCLICKED.has(tag) && !open.some((one) => one.tag === 'svg')) {
      const isLeaf = VOID.has(tag) || isClosed;
      const mine = {
        end:     isLeaf ? end : html.length,
        nameEnd,
        number,
        openEnd: end,
        part,
        start:   next,
      };
      tags.push(mine);
      tagOf.set(part, mine);
    }
    if (tag === 'textarea') {
      // only words in there, whatever they look like
      at = skipTo(html, tag, end);
      part.text = html.slice(end, html.lastIndexOf('<', at - 1));
      const mine = tagOf.get(part);
      if (mine) mine.end = at;
    } else if (!VOID.has(tag) && !isClosed) open.push(part);
  }

  return { body, tags };
};

/** a script or a comment of the head may hold the word too */
const bodyAt = (html: string) => {
  const mark =
    /<!--|<(?<raw>noscript|script|style|template|title)\b|<body\b/giu;

  for (let match = mark.exec(html); match; match = mark.exec(html)) {
    const { raw } = match.groups ?? {};
    if (raw) mark.lastIndex = skipTo(html, raw, mark.lastIndex);
    else if (match[ 0 ] === '<!--')
      mark.lastIndex = after(html, '-->', mark.lastIndex);
    else return match.index;
  }

  return 0;
};

/** the attributes from the tag's name to its `>`; a `>` inside quotes ends nothing */
const readAttributes = (html: string, from: number) => {
  const attrs: Record<string, string> = {};
  let number: Tag[ 'number' ];
  let at = from;

  for (;;) {
    ATTRIBUTE.lastIndex = at;
    const match = ATTRIBUTE.exec(html);
    if (!match?.groups?.name) break;
    at = ATTRIBUTE.lastIndex;
    const name = match.groups.name.toLowerCase();
    const value =
      match.groups.double ?? match.groups.single ?? match.groups.bare ?? '';
    if (name === NUMBER)
      number ??= {
        end:   at,
        start: match.index + match[ 0 ].indexOf(match.groups.name),
        value,
      };
    else if (isNaming(name)) attrs[ name ] ??= value;
  }
  const gt = html.indexOf('>', at);

  return {
    attrs,
    end:      gt === -1 ? html.length : gt + 1,
    hasSlash: gt !== -1 && html[ gt - 1 ] === '/' && gt - 1 >= at - 1,
    number,
  };
};

const isNaming = (name: string): name is (typeof NAMING)[ number ] =>
  (NAMING as readonly string[]).includes(name);

/** the template's own tags: what stands inside them is drawn, they are not */
const isOnlyWrapping = (tag: string) =>
  tag === 'body' ||
  tag === 'x-dc' ||
  tag.startsWith('sc-') ||
  tag === 'dc-import';

const after = (html: string, mark: string, from: number) => {
  const at = html.indexOf(mark, from);

  return at === -1 ? html.length : at + mark.length;
};

const skipTo = (html: string, tag: string, from: number) => {
  const close = new RegExp(`</${ tag }\\s*>`, 'giu');
  close.lastIndex = from;

  return close.exec(html) ? close.lastIndex : html.length;
};

const TAG_START = /<(?<slash>\/?)(?<name>[a-z][^\s/>]*)/iuy;
const ATTRIBUTE =
  /[\s/]*(?<name>[^\s/>=][^\s/>=]*)(?:\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s"'>][^\s>]*)))?/uy;
const NOT_DRAWN = new Set([
  'helmet',
  'noscript',
  'script',
  'style',
  'template',
]);
const UNCLICKED = new Set([ 'br', 'wbr' ]);
const VOID = new Set([
  'area',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);
const TABLE = new Set([ 'table' ]);
/** a tag that opens may end one nobody closed, up to the list or the table it is in */
const ENDS: readonly (readonly [
  opener: ReadonlySet<string>,
  ended: readonly string[],
  stopAt: ReadonlySet<string>,
])[] = [
  [ new Set([ 'li' ]), [ 'li' ], new Set([ 'ol', 'ul' ]) ],
  [ new Set([ 'dd', 'dt' ]), [ 'dd', 'dt' ], new Set([ 'dl' ]) ],
  [ new Set([ 'option' ]), [ 'option' ], new Set([ 'select' ]) ],
  [ new Set([ 'tr' ]), [ 'tr' ], TABLE ],
  [ new Set([ 'td', 'th' ]), [ 'td', 'th' ], new Set([ 'table', 'tr' ]) ],
  [
    new Set([
      'article',
      'aside',
      'div',
      'dl',
      'footer',
      'form',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'header',
      'hr',
      'main',
      'nav',
      'ol',
      'p',
      'section',
      'table',
      'ul',
    ]),
    [ 'p' ],
    new Set([ 'button', 'td', 'th' ]),
  ],
];

export interface Markup {
  body: Part;
  /** the ones that can carry a number, in the file's order */
  tags: Tag[];
}

export interface Tag {
  /** where the element ends in the text, its closing tag included */
  end:     number;
  /** where its name ends in the text: a number goes right behind it */
  nameEnd: number;
  /** the number it carries, and where that attribute stands */
  number:  { end: number; start: number; value: string } | undefined;
  /** where the text of its opening tag ends */
  openEnd: number;
  part:    Part;
  /** where the element starts in the text */
  start:   number;
}
