/**
 * A screen as a plain tree of its elements, so the rule that finds an element
 * again needs no browser and can't differ between the readers that ask it.
 */
export interface Part {
  /** the attributes that name an element: `aria-label`, `alt`, `title`, `id` and the like */
  attrs:    Readonly<Record<string, string>>;
  children: Part[];
  /** the hidden number, in the screen's own markup */
  number?:  string | undefined;
  /** null for the body */
  parent:   Part | null;
  tag:      string;
  /** its own words and those of everything inside it */
  text:     string;
}

export const NUMBER = 'data-vellum';

export const NAMING = [
  'alt',
  'aria-label',
  'aria-labelledby',
  'id',
  'placeholder',
  'title',
] as const;

/** the template's own tags: what stands inside them is drawn, they are not */
export const isOnlyWrapping = (tag: string) =>
  tag === 'body' ||
  tag === 'x-dc' ||
  tag.startsWith('sc-') ||
  tag === 'dc-import';

/** nothing of these is ever seen, their words included */
export const NOT_DRAWN: ReadonlySet<string> = new Set([
  'helmet',
  'noscript',
  'script',
  'style',
  'template',
]);

/** every element of a tree in the order of its markup, the root left out */
export const partsIn = (root: Part): readonly Part[] => {
  const known = inside.get(root);
  if (known) return known;
  const parts: Part[] = [];
  const walk = (part: Part) => {
    for (const child of part.children) {
      parts.push(child);
      walk(child);
    }
  };
  walk(root);
  inside.set(root, parts);

  return parts;
};
const inside = new WeakMap<Part, readonly Part[]>();

export const rootOf = (part: Part): Part => {
  let root = part;

  while (root.parent) root = root.parent;

  return root;
};

/** what it lies in, nearest first, the body left out */
export const aroundPart = (part: Part): Part[] => {
  const parts: Part[] = [];

  for (let one = part.parent; one?.parent; one = one.parent) parts.push(one);

  return parts;
};
