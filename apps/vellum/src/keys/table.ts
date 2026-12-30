import { letterOf } from '@/nav/keys.ts';

/**
 * Every key of vellum, a row an act. A key is changed here and nowhere else: who takes it, what `?` lists and what a button
 * says all read this. ⇧ click, ⌥ drag and ⇧ drag are only listed: the gesture itself reads its ⇧ or ⌥. A press is written as
 * the list shows it: ⇧, ⌘ and ⌥ first, a space between. `on` says on which pages it is listed, under which title and in which
 * words, in this order; a row with none is answered and not listed.
 */
export const TABLE = [
  {
    act:   'walk',
    on:    { blueprint: [ 'pick', 'the next part that way' ] },
    press: 'arrows',
  },
  {
    act:   'pickMore',
    on:    { blueprint: [ 'pick', 'one part more, or less' ] },
    press: '⇧ click',
  },
  {
    act:   'pickAll',
    on:    { blueprint: [ 'pick', 'all parts of this level' ] },
    press: '⌘ a',
  },
  {
    act:   'open',
    on:    { blueprint: [ 'pick', 'write in it, or open it' ] },
    press: '⏎',
  },
  {
    act:   'reword',
    on:    { blueprint: [ 'pick', 'write a section’s name' ] },
    press: '⌥ ⏎',
  },
  {
    act:   'partPanel',
    on:    { blueprint: [ 'pick', 'its colour, letters, look' ] },
    press: '.',
  },
  {
    act:   'toArrow',
    on:    { blueprint: [ 'pick', 'onto its arrow, and its ends' ] },
    press: 'tab',
  },
  { act: 'fromArrow', press: '⇧ tab' },
  {
    act:   'nudge',
    on:    { blueprint: [ 'change', 'move it; hold it for faster' ] },
    press: '⌥ arrows',
  },
  {
    act:   'stretch',
    on:    { blueprint: [ 'change', 'resize it; hold it for faster' ] },
    press: '⌥ ⇧ arrows',
  },
  { act: 'remove', on: { blueprint: [ 'change', 'delete' ] }, press: '⌫' },
  { act: 'freeEnd', press: '⌥ ⌫' },
  { act: 'keepEnd', press: '⏎' },
  { act: 'undo', on: { blueprint: [ 'change', 'undo' ] }, press: '⌘ z' },
  { act: 'redo', on: { blueprint: [ 'change', 'redo' ] }, press: '⇧ ⌘ z' },
  { act: 'copy', on: { blueprint: [ 'copy', 'copy it' ] }, press: '⌘ c' },
  {
    act:   'cut',
    on:    { blueprint: [ 'copy', 'cut it, to move it' ] },
    press: '⌘ x',
  },
  {
    act:   'paste',
    on:    { blueprint: [ 'copy', 'paste it under your mouse' ] },
    press: '⌘ v',
  },
  {
    act:   'duplicate',
    on:    { blueprint: [ 'copy', 'copy it, beside it' ] },
    press: '⌘ d',
  },
  {
    act:   'dragCopy',
    on:    { blueprint: [ 'copy', 'copy it where you let go' ] },
    press: '⌥ drag',
  },
  { act: 'select', on: { blueprint: [ 'draw', 'select' ] }, press: 'v' },
  {
    act:   'hand',
    on:    { blueprint: [ 'draw', 'the hand: drag the view' ] },
    press: 'h',
  },
  { act: 'box', on: { blueprint: [ 'draw', 'box' ] }, press: 'r' },
  { act: 'circle', on: { blueprint: [ 'draw', 'circle' ] }, press: 'o' },
  { act: 'section', on: { blueprint: [ 'draw', 'section' ] }, press: 's' },
  { act: 'arrow', on: { blueprint: [ 'draw', 'arrow' ] }, press: 'a' },
  { act: 'line', on: { blueprint: [ 'draw', 'line' ] }, press: 'l' },
  { act: 'text', on: { blueprint: [ 'draw', 'text' ] }, press: 't' },
  {
    act:   'place',
    on:    { blueprint: [ 'draw', 'put it in the middle' ] },
    press: '⏎',
  },
  {
    act:   'evenSides',
    on:    { blueprint: [ 'draw', 'equal sides' ] },
    press: '⇧ drag',
  },
  {
    act:   'pan',
    on:    { blueprint: [ 'look around', 'move the view' ] },
    press: '⇧ arrows',
  },
  {
    act:   'zoomIn',
    also:  '=',
    on:    { blueprint: [ 'look around', 'zoom in' ] },
    press: '+',
  },
  {
    act:   'zoomOut',
    also:  '_',
    on:    { blueprint: [ 'look around', 'zoom out' ] },
    press: '-',
  },
  {
    act:   'fit',
    on:    { blueprint: [ 'look around', 'the whole drawing' ] },
    press: 'f',
  },
  {
    act:   'closeOne',
    on:    { blueprint: [ 'look around', 'close the part you opened' ] },
    press: 'x',
  },
  {
    act:   'closeAll',
    on:    { blueprint: [ 'look around', 'close what is open' ] },
    press: '⇧ x',
  },
  {
    act:   'option',
    on:    { decisions: [ 'answer', 'pick an option' ] },
    press: '1–9',
  },
  { act: 'youDecide', on: { decisions: [ 'answer', 'you decide' ] }, press: '0' },
  { act: 'tick', on: { decisions: [ 'answer', 'tick' ] }, press: '⏎' },
  {
    act: 'answer',
    on:  {
      blueprint: [ 'comments', 'answer; on a question, tick' ],
      comments:  [ 'answer', 'answer; on a question, tick' ],
    },
    press: '⏎',
  },
  {
    act: 'send',
    on:  {
      decisions: [ 'answer', 'tick and wake the designer' ],
      blueprint: [ 'comments', 'tick and wake' ],
      comments:  [ 'answer', 'tick and wake the designer' ],
    },
    press: '⌘ ⏎',
  },
  {
    act:             'replay',
    isToolOnDrawing: true,
    on:              {
      blueprint: [ 'comments', 'ask for another proposal' ],
      comments:  [ 'answer', 'ask for another proposal' ],
    },
    press: 'a',
  },
  {
    act:             'resolve',
    isToolOnDrawing: true,
    on:              {
      blueprint: [ 'comments', 'settle or resolve it' ],
      comments:  [ 'answer', 'settle or resolve it' ],
    },
    press: 'r',
  },
  {
    act: 'next',
    on:  {
      decisions: [ 'look around', 'next decision' ],
      blueprint: [ 'comments', 'next comment' ],
      comments:  [ 'look around', 'next comment' ],
    },
    outOfScreen: true,
    press:       'j',
  },
  {
    act: 'previous',
    on:  {
      decisions: [ 'look around', 'previous decision' ],
      blueprint: [ 'comments', 'previous comment' ],
      comments:  [ 'look around', 'previous comment' ],
    },
    outOfScreen: true,
    press:       'k',
  },
  {
    act: 'walkRows',
    on:  {
      decisions: [ 'look around', 'up and down the list' ],
      blueprint: [ 'comments', 'up and down, in the list' ],
      comments:  [ 'look around', 'up and down the list' ],
    },
    press: '↑↓',
  },
  {
    act: 'foldRow',
    on:  {
      decisions: [ 'look around', 'fold, unfold, in the list' ],
      blueprint: [ 'comments', 'fold, unfold, in the list' ],
      comments:  [ 'look around', 'fold, unfold, in the list' ],
    },
    press: '←→',
  },
  {
    act:         'settled',
    on:          { decisions: [ 'look around', 'settled ones: show, hide' ] },
    outOfScreen: true,
    press:       's',
  },
  {
    act: 'decisions',
    on:  {
      decisions: [ 'look around', 'decisions' ],
      comments:  [ 'look around', 'decisions' ],
    },
    outOfScreen: true,
    press:       'd',
  },
  {
    act: 'comments',
    on:  {
      decisions: [ 'look around', 'comments' ],
      blueprint: [ 'comments', 'the list' ],
      comments:  [ 'look around', 'comments' ],
    },
    outOfScreen: true,
    press:       'm',
  },
  {
    act: 'panel',
    on:  {
      decisions: [ 'look around', 'the panel: show, hide' ],
      blueprint: [ 'comments', 'the list: show, hide' ],
      comments:  [ 'look around', 'the panel: show, hide' ],
    },
    outOfScreen: true,
    press:       'p',
  },
  {
    act: 'comment',
    on:  {
      decisions: [ 'look around', 'comment on what you click' ],
      blueprint: [ 'comments', 'comment on what you click' ],
      comments:  [ 'look around', 'comment on what you click' ],
    },
    outOfScreen: true,
    press:       'c',
  },
  {
    act: 'allComments',
    on:  {
      decisions: [ 'look around', 'comments on or off' ],
      blueprint: [ 'comments', 'all on or off' ],
      comments:  [ 'look around', 'comments on or off' ],
    },
    outOfScreen: true,
    press:       'n',
  },
  { act: 'pointAtPicked', press: '⏎' },
  {
    act:         'keys',
    on:          { list: [ 'keys', 'this list' ] },
    outOfScreen: true,
    press:       '?',
  },
  {
    act: 'settings',
    on:  {
      decisions: [ 'look around', 'settings' ],
      blueprint: [ 'look around', 'settings' ],
      comments:  [ 'look around', 'settings' ],
      list:      [ 'keys', 'settings' ],
    },
    outOfScreen: true,
    press:       ',',
  },
  {
    act: 'otherMode',
    on:  {
      decisions: [ 'look around', 'over to blueprints' ],
      blueprint: [ 'look around', 'over to designs' ],
      comments:  [ 'look around', 'over to blueprints' ],
      list:      [ 'keys', 'designs or blueprints' ],
    },
    outOfScreen: true,
    press:       'b',
  },
  {
    act: 'back',
    on:  {
      decisions: [ 'look around', 'back to panning' ],
      blueprint: [ 'pick', 'come back out' ],
      comments:  [ 'look around', 'line off; back to panning' ],
      list:      [ 'keys', 'close it' ],
    },
    press: 'esc',
  },
  { act: 'save', press: '⏎' },
  { act: 'newLine', press: '⇧ ⏎' },
] as const satisfies readonly KeyRow[];

const ROWS: ReadonlyMap<KeyAct, KeyRow> = new Map(
  TABLE.map((row) => [ row.act, row ]),
);
const rowOf = (act: KeyAct) => ROWS.get(act) as KeyRow;

/** its signs and its key, as the list writes them: where he draws, a letter alone is a tool's */
export const capsOf = (act: KeyAct, isDrawing = false) => {
  const { isToolOnDrawing, press } = rowOf(act);

  return (isToolOnDrawing && isDrawing ? `⇧ ${ press }` : press).split(' ');
};

/** the same in one word, for a button's hint: `⇧⌘Z` */
export const hintOf = (act: KeyAct, isDrawing = false) => {
  const caps = capsOf(act, isDrawing);
  const cap = caps.at(-1) ?? '';

  return [
    ...caps.slice(0, -1),
    caps.length > 1 && cap.length === 1 ? cap.toUpperCase() : cap,
  ].join('');
};
/** the same inside a sentence: `Shift Enter` */
export const spokenOf = (act: KeyAct) =>
  capsOf(act)
    .map((cap) => SPOKEN[ cap ] ?? cap)
    .join(' ');
const SPOKEN: Record<string, string> = {
  '⇧': 'Shift',
  '⌘': 'Command',
  '⌥': 'Option',
  '⌫': 'Delete',
  '⏎': 'Enter',
  esc: 'Esc',
};

/** the keys a cap stands for, in order: the first option has the first of `1–9` */
export const keysOf = (act: KeyAct) => {
  const cap = capsOf(act).at(-1) ?? '';

  return KEYS_OF[ cap ] ?? [ cap ];
};

/** the key of this act is down, with each sign it asks for; what else is down is for who takes it to say */
export const isKey = (press: Pressed, act: KeyAct, isDrawing = false) => {
  const caps = capsOf(act, isDrawing);
  const cap = caps.at(-1) ?? '';

  return (
    (KEYS_OF[ cap ] ?? [ cap ]).concat(rowOf(act).also ?? []).includes(press.key) &&
    caps
      .slice(0, -1)
      .every(
        (sign) =>
          (sign === '⇧' && press.hasShift) ||
          (sign === '⌘' && press.hasCommand) ||
          (sign === '⌥' && press.hasAlt),
      )
  );
};
/** the arrow key that is down, when it is one of this act's */
export const wayOf = (press: Pressed, act: KeyAct): Way | undefined =>
  isKey(press, act) && isWay(press.key) ? press.key : undefined;
/** the same for an event of a line or a dialog, which keep their own keys */
export const isKeyOf = (event: KeyEvent, act: KeyAct) =>
  isKey(
    {
      hasAlt:     event.altKey,
      hasCommand: event.metaKey || event.ctrlKey,
      hasShift:   event.shiftKey,
      key:        letterOf(event),
    },
    act,
  );

/** a live screen keeps its keys, but for these: they move or open, and never answer */
export const goesOutOfScreen = (key: string) =>
  TABLE.some(
    (row: KeyRow) =>
      row.outOfScreen === true &&
      isKey(
        { hasAlt: false, hasCommand: false, hasShift: false, key },
        row.act as KeyAct,
      ),
  );

/** what `?` shows on a page */
export const listOf = (page: KeyPage): readonly KeyGroup[] => {
  const groups = new Map<string, [press: string, does: string][]>();

  for (const row of TABLE as readonly KeyRow[]) {
    const [ title, does ] = row.on?.[ page ] ?? [];
    if (title === undefined || does === undefined) continue;
    const rows = groups.get(title) ?? [];
    rows.push([
      capsOf(row.act as KeyAct, page === 'blueprint').join(' '),
      does,
    ]);
    groups.set(title, rows);
  }

  return [ ...groups ].map(([ title, rows ]) => ({ rows, title }));
};

const isWay = (key: string): key is Way =>
  (KEYS_OF.arrows as readonly string[]).includes(key);
/** what a cap of the list stands for, where that is no sign of its own */
const KEYS_OF: Record<string, readonly string[]> = {
  '1–9':  [ ...'123456789' ],
  '⌫':    [ 'Backspace', 'Delete' ],
  '⏎':    [ 'Enter' ],
  arrows: [ 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp' ],
  esc:    [ 'Escape' ],
  '←→':   [ 'ArrowLeft', 'ArrowRight' ],
  '↑↓':   [ 'ArrowUp', 'ArrowDown' ],
  tab:    [ 'Tab' ],
};

export type Way = 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp';
export type KeyAct = (typeof TABLE)[ number ][ 'act' ];
export type KeyPage = 'decisions' | 'blueprint' | 'comments' | 'list';
export interface KeyGroup {
  rows:  readonly (readonly [press: string, does: string])[];
  title: string;
}
export interface Pressed {
  hasAlt:     boolean;
  hasCommand: boolean;
  hasShift:   boolean;
  /** a letter is small, with Shift too */
  key:        string;
}

interface KeyRow {
  act:              string;
  /** a second key that does the same, on a keyboard where the first needs a sign */
  also?:            string;
  /** on a drawing its letter alone is a tool's, so there it takes ⇧ */
  isToolOnDrawing?: boolean;
  on?:              Partial<Record<KeyPage, readonly [title: string, does: string]>>;
  /** it works from inside a live screen too */
  outOfScreen?:     boolean;
  press:            string;
}
type KeyEvent = Pick<
  KeyboardEvent,
  'altKey' | 'code' | 'ctrlKey' | 'key' | 'metaKey' | 'shiftKey'
>;
