import { z } from 'zod';

/** a canvas: parts with an id each, drawn from one file in a repo */

/** the letter of a part's id says its kind, so the two can never disagree */
export const KINDS = {
  a: 'arrow',
  b: 'box',
  c: 'circle',
  d: 'board',
  s: 'section',
  t: 'text',
} as const;

export const partId = z
  .string()
  .regex(/^[abcdst][1-9]\d{0,8}$/u, 'is no part id, like b4');
const sectionId = z
  .string()
  .regex(/^s[1-9]\d{0,8}$/u, 'is no section id, like s1');

const FAR = 1_000_000;
const length = z.number().int().min(-FAR).max(FAR);
const side = z.number().int().min(4).max(FAR);
const words = z.string().max(4000);

const placed = {
  /** from the corner of the section it sits in, else from the canvas's own */
  at:   z.tuple([ length, length ]),
  in:   sectionId.optional(),
  size: z.tuple([ side, side ]),
  text: words,
};

/** every field a part may have; one that is not here makes the file broken, so a slip is named and never dropped */
export const partShapes = {
  arrow: z.strictObject({
    from: partId,
    /** none is one-way */
    line: z.enum([ 'dashed', 'plain', 'two-way' ]).optional(),
    text: words.optional(),
    to:   partId,
  }),
  board: z.strictObject({
    ...placed,
    /** the design board it shows, `<job>/<file>` */
    board: z.string().max(400),
  }),
  box: z.strictObject({
    ...placed,
    look: z.enum([ 'card', 'pill' ]).optional(),
  }),
  circle:  z.strictObject(placed),
  section: z.strictObject(placed),
  text:    z.strictObject(placed),
} as const satisfies Record<Kind, z.ZodType>;

export const canvasPart = z.union(Object.values(partShapes));

/** made by the one who asks: the same edit sent again is done once */
const id = z.string().min(1).max(80);

const adding = <K extends Kind>(kind: K) =>
  z.object({
    id,
    does: z.literal('add'),
    kind: z.literal(kind),
    part: partShapes[ kind ],
  });

/** one change to one canvas, the cli's and the page's alike */
export const canvasEdit = z.union([
  adding('arrow'),
  adding('board'),
  adding('box'),
  adding('circle'),
  adding('section'),
  adding('text'),
  z.object({
    does: z.literal('change'),
    id,
    part: partId,
    /** only what is named changes; null takes a field off */
    set:  z.record(z.string(), z.json()),
  }),
  z.object({
    /** with none it stays where it is on the screen, whatever it sits in then */
    at:   placed.at.optional(),
    does: z.literal('move'),
    id,
    /** null takes it out of every section */
    in:   sectionId.nullable().optional(),
    part: partId,
  }),
  z.object({ does: z.literal('delete'), id, part: partId }),
  /** gives back what a delete took: the last one, or the one with this edit id */
  z.object({ does: z.literal('undo'), edit: id.optional(), id }),
]);

export type Kind = (typeof KINDS)[ keyof typeof KINDS ];
export type CanvasEdit = z.infer<typeof canvasEdit>;
export type Arrow = z.infer<(typeof partShapes)[ 'arrow' ]>;
export type Placed = z.infer<
  (typeof partShapes)[ 'board' | 'box' | 'circle' | 'section' | 'text' ]
>;
export type Part = Arrow | Placed;
