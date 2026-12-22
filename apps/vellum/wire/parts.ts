/**
 * A board as a plain tree of its elements. The server reads it from the file,
 * the page from the drawn board, and both ask it the same questions, so the two
 * can't drift apart.
 */
export interface Part {
  /** the attributes that name an element: `aria-label`, `alt`, `title`, `id` and the like */
  attrs:    Readonly<Record<string, string>>;
  children: Part[];
  /** the hidden number, in the board's own markup */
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
