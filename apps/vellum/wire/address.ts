import { aroundPart, partsIn, rootOf } from './parts.ts';
import type { Part } from './parts.ts';

/**
 * Where a comment sits: an element of a board, kept by its hidden number and by
 * what a person would call it, so it is found again in the board's next version.
 */
export const addressOf = (element: Part): Address => {
  const sharing = element.number
    ? withNumber(rootOf(element), element.number)
    : sameTag(element);
  const spoken = spokenOf(element);

  return {
    ...signAddressOf(element, sharing),
    beside: besideOf(element),
    number: element.number,
    shared: element.number ? sharing.length : 0,
    ...(spoken === textOf(element) ? {} : { spoken }),
  };
};

/**
 * The element an address means in a later version of its board, or why nobody
 * can tell. Its number says which tag; rows drawn from one tag share it, and
 * the signs tell those apart. A number on a tag that has nothing left of the old
 * element is another thing. With no number at all, the signs look everywhere.
 */
export const resolve = (body: Part, address: Address): Found => {
  const { number } = address;
  const isNumbered = partsIn(body).some((part) => part.number !== undefined);
  if (!(number && isNumbered)) return findBySigns(body, address);
  const sharing = withNumber(body, number);
  const [ only ] = sharing;
  if (!only) return { moved: goneOr(body, address) };
  if (sharing.length > 1 || address.shared > 1)
    return findBySigns(body, address, sharing);

  return isStillItself(address, only)
    ? { element: only }
    : { moved: 'another thing stands in its place' };
};

/** a block written anew may hold it still, under a new number: what looks like it there can't be told from it */
const goneOr = (body: Part, address: Address) => {
  const all = tagsOf(body).get(address.kind) ?? [];
  if (!hasWords(address))
    return all.some((element) => !hasWords(element))
      ? "it can't be told which one it is now, look at the board"
      : 'it is gone from the board';
  const alike = all.filter(
    (element) => agreeing(address, signsOf(element)) >= 2,
  ).length;
  if (alike > 0)
    return alike === 1
      ? 'it is gone, or the one that looks like it'
      : `it is gone, or one of the ${ alike } that look like it`;
  // something stands there with all around it to the letter as it was
  const isInPlace = all.some((element) => {
    const { tag, words } = besideOf(element);

    return (
      words !== '' &&
      tag === address.beside.tag &&
      words === address.beside.words
    );
  });

  return isInPlace
    ? 'it is gone, or has other words now'
    : 'it is gone from the board';
};

const withNumber = (body: Part, number: string) =>
  partsIn(body).filter((part) => part.number === number);

/** one sign left is enough beside the number, and here «neither lies in a named part» is no sign: two strangers can say that */
const isStillItself = (address: Address, element: Part) => {
  const { label, path, text } = signsOf(element);
  const beside = besideOf(element);

  return (
    // nothing to read on it, then or now: the number is all there ever was
    (isBlank(address, address.beside) && isBlank(signsOf(element), beside)) ||
    (label !== '' && label === address.label) ||
    (text !== '' && text === address.text) ||
    (path.name !== '' && path.name === address.path.name) ||
    (path.id !== '' && path.id === address.path.id) ||
    // as much as a number is put back for, and with a space between its parts, as he reads them
    sharedWords(text, address.text) >= HALF ||
    sharedWords(spokenOf(element), address.spoken ?? address.text) >= HALF ||
    (element.tag === address.kind &&
      beside.tag === address.beside.tag &&
      sharedWords(beside.words, address.beside.words) >= ALMOST)
  );
};

const isBlank = ({ label, path, text }: Signs, beside: Address[ 'beside' ]) =>
  `${ label }${ text }${ path.name }${ path.id }${ beside.words }` === '';

/** the words around it with its own left out, so new words in an old place are seen as that */
const besideOf = (element: Part) => {
  const own = textOf(element);
  const around = aroundPart(element).find((part) => textOf(part) !== own);

  return {
    tag:   around?.tag ?? '',
    words: squash(textOf(around ?? null).replace(own, ' ')),
  };
};

/**
 * An element by its signs alone. No class, style or position is read.
 *
 * Three signs, each on its own: the element's label, its text, and its path
 * (the named parts it lies in). Two that agree find it. Several that look the
 * same are told apart by what stands around them. Anything less is «moved»,
 * with the reason: a comment on the wrong element is worse than one that asks.
 */
export const signAddressOf = (
  element: Part,
  among: readonly Part[] = sameTag(element),
): SignAddress => {
  const signs = signsOf(element);
  const twins = among.filter((other) => isTwin(signs, signsOf(other)));
  const around = aroundOf(element, twins);
  const alike = twins.filter((twin) => aroundOf(twin, twins) === around);

  return {
    ...signs,
    alike: alike.length,
    around,
    name:  [ signs.path.name, nameOf(signs) ].filter(Boolean).join(' › '),
    place: alike.indexOf(element),
    rival: Math.max(
      0,
      ...among
        .filter(
          (other) =>
            other !== element && isSamePath(signs.path, signsOf(other).path),
        )
        .map((other) => sharedWords(signsOf(other).text, signs.text)),
    ),
    twins: twins.length,
  };
};

/** the one of these that has the address's signs, or why nobody can tell */
export const findBySigns = (
  body: Part,
  address: SignAddress,
  among: readonly Part[] = tagsOf(body).get(address.kind) ?? [],
): Found => {
  const all = among
    .filter((element) => element.tag === address.kind)
    .map((element) => ({ element, signs: signsOf(element) }));
  const agree = all.filter(({ signs }) => agreeing(address, signs) >= 2);
  // an exact twin of the old element beats one that shares two signs of three
  const exact = agree.filter(({ signs }) => isTwin(address, signs));
  const hits = exact.length > 0 ? exact : agree;
  if (hits.length === 0)
    return (
      byAlmostText(all, address) ??
      bySurroundings(all, address) ??
      byPathAlone(all, address)
    );

  if (address.twins === 1 && hits.length === 1 && hits[ 0 ])
    return { element: hits[ 0 ].element };
  if (hits.length !== address.twins)
    return {
      moved: `${ address.twins } looked like it, now ${ hits.length } do`,
    };
  const elements = hits.map(({ element }) => element);
  const near = elements.filter(
    (element) => aroundOf(element, elements) === address.around,
  );
  // alike to the last word around them: their order is all there is
  const same = near.length === address.alike ? near[ address.place ] : undefined;

  return same ? { element: same } : { moved: 'what stood around it changed' };
};

/**
 * The words changed a little, in the same place: the one that kept most of
 * them. Only for words nothing beside it came near to, or a row that is gone
 * would hand its comment to the row next to it.
 */
const byAlmostText = (
  all: readonly { element: Part; signs: Signs }[],
  address: SignAddress,
): Found | undefined => {
  if (
    wordsOf(address.text).length < ALMOST_WORDS ||
    address.twins !== 1 ||
    address.rival >= ALMOST
  )
    return undefined;
  const close = all
    .filter(({ signs }) => isSamePath(signs.path, address.path))
    .map(({ element, signs }) => ({
      element,
      share: sharedWords(signs.text, address.text),
    }))
    .toSorted((a, b) => b.share - a.share);
  const [ best, next ] = close;

  return best && best.share >= ALMOST && best.share > (next?.share ?? 0)
    ? { element: best.element }
    : undefined;
};

/** 1 for the same words, 0 for none in common */
export const sharedWords = (one: string, other: string) => {
  const left = [ ...wordsOf(other) ];
  const words = wordsOf(one);
  const all = words.length + left.length;
  let shared = 0;

  for (const word of words) {
    const index = left.indexOf(word);
    if (index === -1) continue;
    left.splice(index, 1);
    shared += 1;
  }

  return all === 0 ? 0 : (2 * shared) / all;
};

const wordsOf = (text: string): readonly string[] => {
  const known = split.get(text);
  if (known) return known;
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  // the rows of one board at most: they are compared with each other
  if (split.size >= MOST_SPLIT) split.clear();
  split.set(text, words);

  return words;
};
const split = new Map<string, readonly string[]>();
const MOST_SPLIT = 5000;

/** a bare number, a bar or an empty cell: as many as there were, among the same words, and it is the one that stands in its turn */
const bySurroundings = (
  all: readonly { element: Part; signs: Signs }[],
  address: SignAddress,
): Found | undefined => {
  if (address.label !== '' || LETTER.test(address.text)) return undefined;
  const elements = all
    .filter(({ signs }) => isTwin(address, signs))
    .map(({ element }) => element);
  const near = elements.filter(
    (element) => aroundOf(element, elements) === address.around,
  );
  const same = near.length === address.alike ? near[ address.place ] : undefined;

  return same && { element: same };
};

/** no label and no text agree: the place alone counts when nothing else could stand there */
const byPathAlone = (
  all: readonly { element: Part; signs: Signs }[],
  address: SignAddress,
): Found => {
  const gone = { moved: 'its words are gone, or somewhere else' };
  const isElsewhere = all.some(
    ({ signs }) =>
      (address.label !== '' && signs.label === address.label) ||
      (address.text !== '' && signs.text === address.text),
  );
  if (isElsewhere) return gone;
  if (!address.isAlone) return gone;
  const [ only, ...others ] = all.filter(
    ({ signs }) =>
      isSamePath(signs.path, address.path) &&
      signs.isAlone &&
      signs.steps === address.steps,
  );

  return only && others.length === 0 ? { element: only.element } : gone;
};

/** read once for each element: a tree never changes */
export const signsOf = (element: Part): Signs => {
  const known = read.get(element);
  if (known) return known;
  const signs = {
    kind:  element.tag,
    label: labelOf(element),
    path:  pathOf(element),
    text:  textOf(element),
    ...stepsOf(element),
  };
  read.set(element, signs);

  return signs;
};
const read = new WeakMap<Part, Signs>();

const tagsOf = (root: Part) => {
  const known = byTag.get(root);
  if (known) return known;
  const tags = Map.groupBy(partsIn(root), (part) => part.tag);
  byTag.set(root, tags);

  return tags;
};
const byTag = new WeakMap<Part, Map<string, Part[]>>();

const sameTag = (element: Part) =>
  tagsOf(rootOf(element)).get(element.tag) ?? [];

const agreeing = (address: SignAddress, signs: Signs) =>
  Number(address.label !== '' && signs.label === address.label) +
  Number(LETTER.test(address.text) && signs.text === address.text) +
  Number(isSamePath(signs.path, address.path));

const isTwin = (one: Signs, other: Signs) =>
  one.label === other.label &&
  one.text === other.text &&
  isSamePath(one.path, other.path);

/** the same named part, by its name or by its id; the words right around it speak for a part with neither */
const isSamePath = (one: Path, other: Path) =>
  (one.name !== '' && one.name === other.name) ||
  (one.id !== '' && one.id === other.id) ||
  (one.words !== '' && one.words === other.words) ||
  // no part around either has a name: the tags that mean something are all there is
  (one.name === '' && other.name === '' && one.tags === other.tags);

const pathOf = (element: Part): Path => {
  const part = aroundPart(element).find((one) => partName(one) !== '');

  return {
    id:   part ? part.attrs.id || (part.attrs[ 'aria-labelledby' ] ?? '') : '',
    name: part ? partName(part) : '',
    tags: aroundPart(element)
      .map((one) => one.tag)
      .filter((tag) => !PLAIN.has(tag))
      .join(' '),
    words: textOf(
      aroundPart(element).find((one) => textOf(one) !== textOf(element)) ??
        null,
    ),
  };
};

/** every tag from the nearest named part down, and whether each of them is the only one of its kind there */
const stepsOf = (element: Part) => {
  const steps: string[] = [];
  let isAlone = true;

  for (
    let part: Part | null = element;
    part?.parent && (part === element || !partName(part));
    part = part.parent
  ) {
    const { tag } = part;
    const beside = part.parent.children;
    isAlone &&= beside.filter((one) => one.tag === tag).length === 1;
    steps.unshift(tag);
  }

  return { isAlone, steps: steps.join(' ') };
};

/** a part has a name of its own: its label, the heading it opens with, or a kind no other part has; the whole page is no part */
const partName = (part: Part) => {
  if (part.tag === 'main') return '';
  const label = labelOf(part);
  if (label) return label;
  if (!SECTIONS.has(part.tag)) return '';
  const heading = partsIn(part).find((one) => /^h[1-6]$/u.test(one.tag));
  if (heading) return short(textOf(heading));

  return sameTag(part).length === 1 ? part.tag : '';
};

/** the words of the nearest parent that no other of its twins shares */
const aroundOf = (element: Part, twins: readonly Part[]) => {
  const others = twins.filter((twin) => twin !== element);

  for (let part = element.parent; part?.parent; part = part.parent) {
    if (others.some((twin) => isInside(twin, part))) break;
    const text = textOf(part);
    if (text !== textOf(element)) return text;
  }

  return '';
};

const isInside = (part: Part, outer: Part | null) => {
  let one: Part | null = part;

  while (one && one !== outer) one = one.parent;

  return one !== null;
};

const labelOf = (element: Part) => {
  const { attrs } = element;
  const named = (attrs[ 'aria-labelledby' ]?.split(/\s+/u) ?? [])
    .map(
      (id) =>
        partsIn(rootOf(element)).find((one) => one.attrs.id === id)?.text ?? '',
    )
    .join(' ');

  return squash(
    named.trim() ||
      (attrs[ 'aria-label' ] ??
        attrs.alt ??
        attrs.title ??
        attrs.placeholder ??
        ''),
  );
};

const nameOf = (signs: Signs) => signs.label || short(signs.text) || signs.kind;

const textOf = (element: Part | null) => squash(element?.text ?? '');
/** «3», «fish» and «live» in one box are three words, not «3fishlive» */
export const spokenOf = (element: Part): string => {
  const known = spokenBy.get(element);
  if (known !== undefined) return known;
  const pieces: string[] = [];
  let from = 0;

  for (const child of element.children) {
    const at = element.text.indexOf(child.text, from);
    if (at === -1) continue;
    pieces.push(element.text.slice(from, at), spokenOf(child));
    from = at + child.text.length;
  }
  pieces.push(element.text.slice(from));

  const words = squash(pieces.join(' ')).replaceAll(/ (?=[,.;:!?)])/gu, '');
  spokenBy.set(element, words);

  return words;
};
const spokenBy = new WeakMap<Part, string>();
const squash = (text: string) => text.replaceAll(/\s+/gu, ' ').trim();
const short = (text: string) =>
  text.length > NAME_LENGTH ? `${ text.slice(0, NAME_LENGTH).trim() }…` : text;

const NAME_LENGTH = 40;
/** a bare number says how many or which one, never what it is */
const LETTER = /\p{L}/u;
/** fewer words than this are too few to be almost the same */
const ALMOST_WORDS = 4;
/** the share of words that must stay for a changed text to be the same text */
const ALMOST = 0.6;
/** beside its number, or in its old place, half is enough: «Selected work» is «Selected projects» still */
export const HALF = 0.5;
/** a letter or a number alone is a mark, «x» or «3», and tells nothing */
export const hasWords = ({ text }: Pick<Part, 'text'>) =>
  /\p{L}{2}|\p{Lo}/u.test(text);
/** wrappers a designer adds and drops without a thought */
const PLAIN = new Set([ 'div', 'span', 'x-dc' ]);
const SECTIONS = new Set([
  'article',
  'aside',
  'dialog',
  'fieldset',
  'footer',
  'form',
  'header',
  'nav',
  'section',
]);

export type Found = { element: Part } | { moved: string };

export interface Address extends SignAddress {
  /** the words around it, its own left out */
  beside:  { tag: string; words: string };
  number?: string | undefined;
  /** how many elements carried that number, itself included */
  shared:  number;
  /** its words with a space between its parts, where the text runs them into one another; to show, never to find it by */
  spoken?: string | undefined;
}

export interface SignAddress extends Signs {
  /** how many of its twins have the same words around them, itself included */
  alike:  number;
  /** the words around it that tell it from its twins */
  around: string;
  /** as a person reads it: its parts, then its own name */
  name:   string;
  /** its turn among the ones alike */
  place:  number;
  /** how close the words of its nearest lookalike came */
  rival:  number;
  /** how many read exactly the same, itself included */
  twins:  number;
}

interface Signs {
  /** the only one of its kind where it stands, and so is every wrapper up to its named part */
  isAlone: boolean;
  kind:    string;
  label:   string;
  path:    Path;
  steps:   string;
  text:    string;
}

/** the nearest named part it lies in */
interface Path {
  id:    string;
  name:  string;
  tags:  string;
  /** the first words around it that are not its own */
  words: string;
}
