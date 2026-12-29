import { z } from 'zod';

import { endPlace } from './arrow-end.ts';
import type { BlueprintComments } from './comments.ts';
import { isLoose } from './loose-end.ts';

/** a blueprint: parts with an id each, drawn from one file in a repo */

/** the letter of a part's id says its kind, so the two can never disagree */
export const KINDS = {
  a: 'arrow',
  b: 'box',
  c: 'circle',
  d: 'screen',
  s: 'section',
  t: 'text',
} as const;

export const partId = z
  .string()
  .regex(/^[abcdst][1-9]\d{0,8}$/u, 'is no part id, like b4');
export const sectionId = z
  .string()
  .regex(/^s[1-9]\d{0,8}$/u, 'is no section id, like s1');

/** where an arrow ends: a part, or a spot where it goes nowhere yet */
const arrowEnd = z
  .string()
  .refine((end) => partId.safeParse(end).success || isLoose(end), {
    error: ({ input }) =>
      String(input).includes(',')
        ? 'is no spot to end on, like 40,80 or 40,80 in s1'
        : 'is no part id, like b4',
  });

const FAR = 1_000_000;
const length = z.number().int().min(-FAR).max(FAR);
const side = z.number().int().min(4).max(FAR);
export const MOST_LETTERS = 4000;
/** the letters in the name of a design's screen, its design in front */
export const MOST_SCREEN = 400;
const words = z.string().max(MOST_LETTERS);

/** what a colour means is the drawing's own */
export const COLOURS = [ 'blue', 'green', 'yellow', 'red' ] as const;
export type Colour = (typeof COLOURS)[ number ];
/** beside the normal ones, which no part names */
export const LETTER_SIZES = [ 'small', 'large' ] as const;
export type LetterSize = (typeof LETTER_SIZES)[ number ];
const colour = z
  .enum(COLOURS, { error: `one of ${ COLOURS.join(', ') }, or none` })
  .optional();
const letters = z
  .enum(LETTER_SIZES, {
    error: `one of ${ LETTER_SIZES.join(', ') }, or none for normal ones`,
  })
  .optional();
/** how a part with words of its own looks, none where it is as always */
const dressed = { colour, letters };

/** what a part is about, for the panel beside the drawing */
const description = words.min(1).optional();

const placed = {
  /** from the corner of the section it sits in, else from the blueprint's own */
  at:   z.tuple([ length, length ], { error: 'is two whole numbers, like 40,80' }),
  description,
  in:   sectionId.optional(),
  /** a hand put it there: a tidy leaves it where it is */
  pin:  z.literal(true).optional(),
  size: z.tuple([ side, side ], {
    error: 'is two whole numbers of 4 or more, like 240,72',
  }),
  text: words,
};

/** every field a part may have; one that is not here makes the file broken, so a slip is named and never dropped */
export const partShapes = {
  arrow: z.strictObject({
    colour,
    from:   arrowEnd,
    /** where on that part a hand or an agent put the end; none leaves it to the layout */
    fromAt: endPlace.optional(),
    /** none is one-way */
    line:   z.enum([ 'dashed', 'plain', 'two-way' ]).optional(),
    text:   words.optional(),
    to:     arrowEnd,
    toAt:   endPlace.optional(),
  }),
  screen: z.strictObject({
    ...placed,
    /** the screen of a design it shows, `<design>/<file>` */
    screen: z.string().max(MOST_SCREEN),
  }),
  box: z.strictObject({
    ...placed,
    ...dressed,
    look: z.enum([ 'card', 'pill' ]).optional(),
  }),
  circle:  z.strictObject({ ...placed, ...dressed }),
  section: z.strictObject({
    ...placed,
    ...dressed,
    /** it opens and closes: its size is the closed one, and what it holds stands in it as it does once it is open */
    level: z.literal(true).optional(),
  }),
  text: z.strictObject({ ...placed, ...dressed }),
} as const satisfies Record<Kind, z.ZodType>;

export const blueprintPart = z.union(Object.values(partShapes));

/** a new part may leave its place and its size to the layout; with a place it is pinned */
const LEFT = { at: true, size: true } as const;
const newShapes = {
  arrow:   partShapes.arrow,
  screen:  partShapes.screen.partial(LEFT),
  box:     partShapes.box.partial(LEFT),
  circle:  partShapes.circle.partial(LEFT),
  section: partShapes.section.partial(LEFT),
  text:    partShapes.text.partial(LEFT),
};

/** who says or changes something: dima, or an agent by a name of its own */
export const agentName = z.string().trim().toLowerCase().min(1).max(40);

export const MARK_LETTERS = 4;
/** how a part stood when the one who asks saw it: the part, and then what a delete of it would take along */
const seenMark = z
  .string()
  .regex(
    new RegExp(`^(?:[0-9a-z]{${ MARK_LETTERS }}){1,2}$`, 'u'),
    'is no mark, like k3f9: take it as it was printed',
  );
/** an id as it is printed, with its mark or without */
export const readMarked = (word: string): { id: string; saw?: string } => {
  const { id, saw } =
    /^(?<id>[abcdst]\d+)~(?<saw>.*)$/u.exec(word)?.groups ?? {};

  return id === undefined || saw === undefined ? { id: word } : { id, saw };
};

/** made by the one who asks: the same edit sent again is done once */
const id = z
  .string()
  .max(80)
  .regex(/^[\w-]+$/u, 'is letters, digits, - and _');

/** what he takes a part by to make it larger or smaller */
export const SIDES = [ 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw' ] as const;
export type Side = (typeof SIDES)[ number ];

/** `by` is none for an agent that gives no name, and in a line from before there were names */
const asked = { by: agentName.optional(), id };
const seen = { ...asked, saw: seenMark.optional() };

const adding = <K extends Kind>(kind: K) =>
  z.object({
    ...asked,
    does: z.literal('add'),
    kind: z.literal(kind),
    part: newShapes[ kind ],
  });
/** a drawing holds far fewer in one section */
const MOST_TAKEN = 5000;

const changing = z.object({
  ...seen,
  does: z.literal('change'),
  part: partId,
  /** only what is named changes; null takes a field off */
  set:  z.record(z.string(), z.json()),
  /** the words he saw as he wrote his over them: with others there by now it is refused */
  was:  z.string().optional(),
});
const moving = z.object({
  ...seen,
  /** with none it stays where it is in the window, whatever it sits in then */
  at:   placed.at.optional(),
  does: z.literal('move'),
  /** null takes it out of every section */
  in:   sectionId.nullable().optional(),
  part: partId,
});
const deleting = z.object({
  ...seen,
  does: z.literal('delete'),
  part: partId,
  /** the words he saw as he emptied it */
  was:  z.string().optional(),
});
/** the edit round several of them says who, which and what he saw */
const ROUND_IT = { by: true, id: true, saw: true } as const;

/** one change to one blueprint, the cli's and the page's alike */
export const blueprintEdit = z.discriminatedUnion('does', [
  z.discriminatedUnion(
    'kind',
    [
      adding('arrow'),
      adding('screen'),
      adding('box'),
      adding('circle'),
      adding('section').extend({
        /** the parts he drew it round: those that lie whole in it once it lands go into it, right where they stand */
        takes: z.array(partId).max(MOST_TAKEN).optional(),
      }),
      adding('text'),
    ],
    { error: `is none of ${ Object.values(KINDS).join(', ') }` },
  ),
  changing,
  moving,
  /** by one of its sides or corners: what is not held stays, and so does what stands in a section */
  z.object({
    ...seen,
    does:   z.literal('resize'),
    /** it keeps its shape */
    isEven: z.literal(true).optional(),
    part:   partId,
    side:   z.enum(SIDES),
    size:   placed.size,
  }),
  deleting,
  /** what he did to all the parts he had picked: all of it, or nothing once one of them stands otherwise than he saw it */
  z.object({
    ...asked,
    does:  z.literal('several'),
    edits: z
      .array(
        z.discriminatedUnion('does', [
          changing.omit(ROUND_IT),
          moving.omit(ROUND_IT),
          deleting.omit(ROUND_IT),
        ]),
      )
      .min(1)
      .max(MOST_TAKEN),
    /** the mark of each part he had picked, one that goes along with another too */
    saw: z.record(partId, seenMark),
  }),
  /** parts as they were when he copied them, there or gone by now, each with a number of its own: what is said on one stays there */
  z.object({
    ...asked,
    does:  z.literal('copy'),
    /** by the ids they had; what one of them is in or joins is among them, but for the section of a root */
    parts: z
      .record(partId, blueprintPart)
      .refine((parts) => Object.keys(parts).length <= MOST_TAKEN),
    /** those that stand in no other of them, and where each goes */
    roots: z
      .array(
        z.object({
          at: placed.at,
          id: partId,
          in: sectionId.nullable(),
        }),
      )
      .min(1),
  }),
  /** lays the whole blueprint out anew, or one section, round what is pinned */
  z.object({ ...asked, does: z.literal('tidy'), part: sectionId.optional() }),
  /** draws a parts file into one level, whole or not at all; a name in it that is an id of that level means that part */
  z.object({
    ...asked,
    does: z.literal('dig'),
    draw: z.string().max(200_000),
    part: sectionId,
  }),
  /** takes the pin off a part, or off all of them */
  z.object({ ...seen, does: z.literal('free'), part: partId.optional() }),
  /** takes back an edit, an undo too: the one with this edit id, else the last one of whoever asks */
  z.object({ ...asked, does: z.literal('undo'), edit: id.optional() }),
  /** does again what the last undo of whoever asks took back, until that one makes a new edit */
  z.object({ ...asked, does: z.literal('redo') }),
]);

/** his hand is on a part, said again every few seconds until he lets go; `key` is of this one hold */
export const holdBody = z.object({
  isOver: z.literal(true).optional(),
  key:    id,
  /** one hand a page: the next thing it takes ends the hold before */
  page:   id,
  part:   partId,
});
export type HoldBody = z.infer<typeof holdBody>;
/** the edit he let go with ends the hold: told apart, an agent's edit could land between the two */
export const endsHold = z.object({ hold: id.optional() });

/** a blueprint's name, and so its file's: `<repo>/vellum/<name>.blueprint.json` */
export const blueprintName = z
  .string()
  .regex(
    /^[a-z0-9][a-z0-9-]{0,59}$/u,
    'a blueprint name is lower-case letters, digits and hyphens',
  );

export const newBlueprintBody = z.object({
  /** a parts file it is drawn from; none is an empty one */
  draw: z.string().max(200_000).optional(),
  name: blueprintName,
  repo: z.string(),
});
/** `undoes`: what his delete or rename answered, so its undo touches that very drawing and no later one of the name */
/** `to`: another name for a deleted one, where a live one has its own by now */
export const recoverBody = z.object({
  name:   z.string(),
  to:     blueprintName.optional(),
  undoes: z.string().optional(),
});
export const renameBody = z.object({
  to:     blueprintName,
  undoes: z.string().optional(),
});

export type Kind = (typeof KINDS)[ keyof typeof KINDS ];
export type BlueprintEdit = z.infer<typeof blueprintEdit>;
export type CopyEdit = Extract<BlueprintEdit, { does: 'copy' }>;
export type SeveralEdit = Extract<BlueprintEdit, { does: 'several' }>;
/** the parts an edit names */
export const partsNamedIn = (edit: BlueprintEdit): readonly string[] => {
  if (edit.does === 'several') return edit.edits.map(({ part }) => part);

  return 'part' in edit && typeof edit.part === 'string' ? [ edit.part ] : [];
};
export type Arrow = z.infer<(typeof partShapes)[ 'arrow' ]>;
type Section = z.infer<(typeof partShapes)[ 'section' ]>;
export type Placed = z.infer<
  (typeof partShapes)[ 'screen' | 'box' | 'circle' | 'section' | 'text' ]
>;
export type Part = Arrow | Placed;

export const kindOf = (id: string): Kind =>
  KINDS[ id.slice(0, 1) as keyof typeof KINDS ];
export const isArrow = (part: Part): part is Arrow => 'from' in part;
export const isPlaced = (part: Part | undefined): part is Placed =>
  part !== undefined && !isArrow(part);

export const isLevel = (part: Part | undefined): part is Section =>
  part !== undefined && 'level' in part && part.level === true;

/** the levels that show nothing of what they hold, so each is one thing like a box: no arrow runs over it */
export const tilesIn = (blueprint: ReadonlyMap<string, Part>) => {
  const tiles = new Set<string>();

  for (const [ id, part ] of blueprint) if (isLevel(part)) tiles.add(id);
  if (tiles.size > 0)
    for (const part of blueprint.values())
      if (isPlaced(part) && part.in !== undefined) tiles.delete(part.in);

  return tiles;
};

/** where a part stands on the whole blueprint */
export const placeOf = (
  blueprint: ReadonlyMap<string, Part>,
  id: string,
): [number, number] => {
  let x = 0;
  let y = 0;

  for (let at: string | undefined = id; at !== undefined;) {
    const part = blueprint.get(at);
    if (!isPlaced(part)) break;
    x += part.at[ 0 ];
    y += part.at[ 1 ];
    at = part.in;
  }

  return [ x, y ];
};

/** the sections a part sits in, the outermost first */
export const sectionsAround = (
  parts: ReadonlyMap<string, Part>,
  id: string,
) => {
  const around: string[] = [];

  for (let part = parts.get(id); isPlaced(part) && part.in !== undefined;) {
    around.unshift(part.in);
    part = parts.get(part.in);
  }

  return around;
};
/** it stands in this section, or in one in it */
export const isWithin = (
  parts: ReadonlyMap<string, Part>,
  id: string,
  section: string,
) => sectionsAround(parts, id).includes(section);

/** what a dig made of the names of its file */
export const dug = z.object({
  /** what the level held and the file does not name: it stays */
  left: z.array(partId).readonly(),
  /** each new name with the id it got, in the order of the lines */
  made: z.array(z.object({ id: partId, name: z.string() })).readonly(),
});
export type Dug = z.infer<typeof dug>;

/** what became of an edit */
export type Landed =
  | {
      /** what went or came with the part: a section's insides, the arrows */
      also:   string[];
      dug?:   Dug | undefined;
      edit:   string;
      is:     'saved';
      /** the ids the writer knows whole, with the marks of what landed; none for the others, and when it is told a second time */
      marks?: Record<string, string>;
      /** the part as it is, when it held something the writer had not read */
      now?:   string;
      /** none when it was about the whole blueprint */
      part?:  string | undefined;
    }
  /** it is not in the file and never will be */
  | {
      is:       'refused';
      /** a step back or on that found nothing to go to, so it meant no edit */
      isEmpty?: true;
      why:      string;
    }
  /** nobody can write the file this moment: nothing was done, and the same edit may be sent again */
  | {
      /** dima has this part in his hand */
      held?: string;
      is:    'not now';
      why:   string;
    }
  /** a death came between, and the file can't tell right now */
  | { is: 'unknown'; why: string };

/** a blueprint as the page draws it and the command prints it */
export interface BlueprintView extends BlueprintComments {
  /** the parts his last «add»s made, by the id of the edit */
  added:        Record<string, string>;
  /** and the parts that each copy of his made, but for those in another of them */
  copied:       Record<string, readonly string[]>;
  /** which of the drawings that had this name `parts` is, from 0 */
  drawing:      number;
  /** the places in its edit log that nobody can read: such an edit, sent again, lands twice */
  broken:       string[];
  /** the highest number of each kind ever given here, so the page knows the next one */
  given:        Partial<Record<Kind, number>>;
  /** the parts are the last good drawing, and not what the file holds */
  isLast:       boolean;
  /** arrows with an end that is not there: in the file, and not drawn */
  loose:        { id: string; lost: string }[];
  /** whether an agent waits on it for what he sends */
  listens:      'no' | 'unknown' | 'yes';
  name:         string;
  /** none when there never was a drawing here */
  parts:        Record<string, Part> | undefined;
  /** the ones his hand put where they stand: pinned, so a tidy leaves them there */
  placedByDima: string[];
  repo:         string;
  /** the same under every name the drawing gets, and no other's */
  storeId?:     string | undefined;
  /** whether an edit of dima's is left to take back, and one to do again */
  steps:        { redo: boolean; undo: boolean };
  /** why the file holds no drawing now, so no edit goes in */
  why?:         string | undefined;
}

/** the shapes of a drawing in the order they are drawn, and the way of each arrow; no words */
export interface BlueprintOutline {
  shapes: {
    /** its left, its top, how wide and how high */
    at:     readonly [number, number, number, number];
    colour: Colour | undefined;
    kind:   Exclude<Kind, 'arrow'>;
    /** of its corners; half of a side is a round one */
    round:  number;
  }[];
  ways: {
    colour:  Colour | undefined;
    corners: (readonly [number, number])[];
  }[];
}

export interface BlueprintEntry {
  name:     string;
  repo:     string;
  /** none when its file can't be read now */
  outline?: BlueprintOutline | undefined;
  /** its title, the text that stands over all of it */
  says?:    string | undefined;
  /** as `BlueprintView` has it; none before anybody opened it */
  storeId?: string | undefined;
  /** its name is taken twice, so it opens nowhere */
  why?:     string | undefined;
}

/** one he deleted: all of it is kept, and its name is free */
export interface DeletedBlueprint {
  at:       string;
  /** where it lies, which nothing else can be called: a call names it by this */
  folder:   string;
  name:     string;
  /** none when what is kept of it can't be read */
  outline?: BlueprintOutline | undefined;
  repo:     string;
  /** what recovers or renames this very one */
  undoes:   string;
}
export const sayDeleted = (name: string) => `${ name } is deleted`;

/** a drawing that was replaced from outside, and can be recovered */
export interface KeptDrawing {
  at:    string;
  name:  string;
  /** none in one that was broken */
  parts: number | undefined;
}

/** which screen of a design a part of a blueprint means, or why there is none */
export type ScreenOnBlueprint = (
  | { file: string; h: number; design: string; title: string; w: number }
  | {
      /** the first time it was missed, for one that was seen here before */
      since?: number | undefined;
      why:    string;
    }
) & {
  /** the pictures there are of it, each by when it was taken */
  pictures: Partial<Record<Theme, number>>;
};

const theme = z.enum([ 'dark', 'light' ]);
export type Theme = z.infer<typeof theme>;
/** the screens he has in view, told again while he looks: only of these a picture is taken */
export const inViewBody = z.object({ ids: z.array(partId).max(200), theme });
export const themeName = theme;

/** a screen runs only while he uses it: woken by the id of its part, let go by its key */
export const wakeBody = z.object({ id: partId });
export const sleepBody = z.object({ key: z.string() });

export interface AwakeScreen {
  file: string;
  /** it is served under it, and only until it sleeps */
  key:  string;
}

/** all a screen that is awake can say to the page round it */
export const ESC_FROM_SCREEN = 'vellum: esc';
export const DRAWN_IN_SCREEN = 'vellum: drawn';
