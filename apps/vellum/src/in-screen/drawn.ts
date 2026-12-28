import type { Part } from '../../wire/index.ts';
import { isOnlyWrapping, NAMING, NOT_DRAWN, NUMBER } from '../../wire/index.ts';

/** a screen as it stands drawn, in the shape its file is read in, and which element each part is */
export const drawnParts = (doc: Document): Drawn => {
  const elementOf = new Map<Part, Element>();
  const partOf = new Map<Element, Part>();
  const body = partFrom(null, 'body');
  const fill = (parent: Part, from: Element) => {
    for (const node of from.childNodes) {
      if (node.nodeType === TEXT) parent.text += node.nodeValue ?? '';
      if (node.nodeType !== ELEMENT) continue;
      const element = node as Element;
      const tag = element.localName.toLowerCase();
      if (NOT_DRAWN.has(tag)) continue;
      if (isOnlyWrapping(tag) || isMount(element)) {
        fill(parent, element);
        continue;
      }
      const part = partFrom(parent, tag, element);
      parent.children.push(part);
      elementOf.set(part, element);
      partOf.set(element, part);
      fill(part, element);
      parent.text += part.text;
    }
  };
  fill(body, doc.body);

  return { body, elementOf, partOf };
};

/** where the runtime draws the screen: two boxes around it that are in no file */
const isMount = (element: Element) =>
  element.id === MOUNT || element.parentElement?.id === MOUNT;
const MOUNT = 'dc-root';

const partFrom = (
  parent: Part | null,
  tag: string,
  element?: Element,
): Part => ({
  attrs: Object.fromEntries(
    NAMING.flatMap((name) => {
      const value = element?.getAttribute(name);

      return value ? [[ name, value ]] : [];
    }),
  ),
  children: [],
  number:   element?.getAttribute(NUMBER) ?? undefined,
  parent,
  tag,
  text:     '',
});

/** what a pointer means: a line of a drawing is the drawing, a button's drawing is the button */
export const pointedAt = (hit: Element): Element => {
  const drawing = hit.closest('svg:not(svg svg)');
  if (!drawing) return hit;
  const control = drawing.closest('a, button, label, [role=button]');

  return control && textOf(control) === textOf(drawing) ? control : drawing;
};

const textOf = (element: Element) =>
  (element.textContent ?? '').replaceAll(/\s+/gu, ' ').trim();

const TEXT = 3;
const ELEMENT = 1;

export interface Drawn {
  body:      Part;
  elementOf: ReadonlyMap<Part, Element>;
  partOf:    ReadonlyMap<Element, Part>;
}
