import { describe, expect, it } from 'vitest';

import type { KeyPage } from './table.ts';
import {
  capsOf,
  goesOutOfScreen,
  hintOf,
  isKeyOf,
  keysOf,
  listOf,
  TABLE,
} from './table.ts';
import type { Now, Press } from './who-takes.ts';
import { actOf } from './who-takes.ts';

const KEYS = [
  'ArrowUp',
  '⇧ArrowUp',
  'Enter',
  '⌘Enter',
  'Escape',
  'x',
  '⇧x',
  'a',
  'r',
  '⇧a',
  '⇧r',
  'o',
  's',
  't',
  'l',
  '.',
  'v',
  'h',
  '⌥Enter',
  'j',
  'k',
  'c',
  'd',
  'm',
  'n',
  'b',
  'p',
  '?',
  ',',
  'f',
  '+',
  '-',
  '⌥ArrowUp',
  '⌥⇧ArrowUp',
  'Backspace',
  '⌥Backspace',
  'Tab',
  '⇧Tab',
  '⌘z',
  '⇧⌘z',
  '⌘a',
  '⌘c',
  '⌘d',
  '⌘v',
  '⌘x',
] as const;
type Key = (typeof KEYS)[ number ];
/** what each key does with nothing on top: a state says only what is other there */
const BARE: Row = {
  '-':          'drawing.zoom(false)',
  '?':          'keys.toggle()',
  ',':          'settings.toggle()',
  '+':          'drawing.zoom(true)',
  '⇧ArrowUp':   'drawing.pan(ArrowUp)',
  '⇧x':         'drawing.closeAll()',
  a:            'tools.pick(arrow)',
  ArrowUp:      'drawing.walk(ArrowUp)',
  c:            'pointer.toggle()',
  d:            '·',
  m:            'tabs.openComments()',
  n:            'numbers.toggle()',
  b:            'modes.goOver()',
  Enter:        '·',
  Escape:       'drawing.stepOut()',
  '⌘Enter':     '·',
  f:            'drawing.fit()',
  j:            'panel.toggle()',
  k:            'panel.toggle()',
  p:            'panel.toggle()',
  o:            'tools.pick(circle)',
  r:            'tools.pick(box)',
  s:            'tools.pick(section)',
  t:            'tools.pick(text)',
  l:            'tools.pick(line)',
  '.':          '·',
  '⌥Enter':     '·',
  v:            'tools.select()',
  h:            'tools.pick(hand)',
  '⇧a':         '·',
  '⇧r':         '·',
  x:            'drawing.closeOne()',
  '⌥ArrowUp':   '·',
  '⌥⇧ArrowUp':  '·',
  '⌘z':         'drawing.undo()',
  '⇧⌘z':        'drawing.redo()',
  '⌘a':         'drawing.pickAll()',
  '⌘c':         '·',
  '⌘d':         'drawing.paintNothing()',
  '⌘v':         'drawing.paste()',
  '⌘x':         '·',
  Backspace:    '·',
  '⌥Backspace': '·',
  Tab:          '·',
  '⇧Tab':       '·',
};
const NONE = Object.fromEntries(KEYS.map((key) => [ key, '·' ])) as Row;

const NOTHING = {
  drawing:  { isAwake: false, isHolding: false, picked: undefined },
  keys:     { isOpen: false },
  modes:    { isThere: true },
  numbers:  { isThere: true },
  panel:    { isAway: true },
  pointer:  { isOn: false },
  settings: { isOpen: false },
  tabs:     { hasDecisions: false },
  tools:    { isDrawing: false, tool: undefined },
} satisfies Now;
const picked = (
  is: 'screen' | 'covered' | 'part' | 'several' | 'words',
): Now => ({
  ...NOTHING,
  drawing: { isAwake: false, isHolding: false, picked: is },
});
const COPIES = {
  '⌘c': 'drawing.copy()',
  '⌘d': 'drawing.duplicate()',
  '⌘x': 'drawing.cut()',
};
/** of the picked part itself */
const CHANGES = {
  ...COPIES,
  '⌥ArrowUp':  'drawing.nudge(ArrowUp)',
  '⌥⇧ArrowUp': 'drawing.stretch(ArrowUp)',
  Backspace:   'drawing.remove()',
};
const onEnd = (end: 'from' | 'none' | 'to', isHolding = false): Now => ({
  ...NOTHING,
  drawing: { end, isAwake: false, isHolding, picked: 'words' },
});
/** on an end of the picked arrow the arrow keys are its own, and ⌫ alone deletes nothing */
const ENDS = {
  ...COPIES,
  ArrowUp:      'drawing.moveEnd(toPart, ArrowUp)',
  Enter:        'drawing.putEnd()',
  Escape:       'drawing.goToEnd(none)',
  '⌥ArrowUp':   'drawing.moveEnd(alongOutline, ArrowUp)',
  '⌥Backspace': 'drawing.freeEnd()',
  '⌥Enter':     'drawing.reword()',
  '⌥⇧ArrowUp':  'drawing.moveEnd(toMiddle, ArrowUp)',
};
const LIST: Now = {
  comments: { open: undefined },
  panel:    { isAway: false },
};
const STEPS = { j: 'comments.step(1)', k: 'comments.step(-1)' };
const QUESTION: Now = { ...NOTHING, ...LIST, comments: { open: 'asks' } };
const SAID: Now = { ...NOTHING, ...LIST, comments: { open: 'says' } };
const ANSWERS = {
  ...STEPS,
  '⇧a':     'comments.replay()',
  Enter:    'comments.tick(false)',
  Escape:   'panel.putAway()',
  '⌘Enter': 'comments.tick(true)',
  '⇧r':     'comments.resolve()',
};
const AWAKE: Now = {
  ...NOTHING,
  drawing: { isAwake: true, isHolding: false, picked: 'screen' },
};

/** `keys-table.md` of slice 8, a state a line: what of it is other than with nothing on top */
const STATES: Record<
  string,
  [now: Now, other: Partial<Row>, on?: Press[ 'on' ]]
> = {
  'a box, a circle, a text, an arrow': [
    picked('words'),
    { ...CHANGES, Enter: 'drawing.reword()', '⌥Enter': 'drawing.reword()' },
  ],
  'an arrow with its two grips': [
    onEnd('none'),
    {
      ...CHANGES,
      Enter:    'drawing.reword()',
      '⌥Enter': 'drawing.reword()',
    },
  ],
  'an arrow with its panel': [
    {
      ...NOTHING,
      drawing: { ...picked('words').drawing, hasPanel: true },
    } as Now,
    {
      ...CHANGES,
      '.':      'drawing.goToPanel()',
      Enter:    'drawing.reword()',
      '⌥Enter': 'drawing.reword()',
    },
  ],
  'in the panel, where arrows walk and Enter picks': [
    picked('words'),
    {
      ...COPIES,
      ArrowUp:    '·',
      '.':        'drawing.leavePanel()',
      Escape:     'drawing.leavePanel()',
      '⇧ArrowUp': '·',
      '⌥Enter':   '·',
    },
    'panel',
  ],
  'on the start of an arrow': [
    onEnd('from'),
    { ...ENDS, Tab: 'drawing.goToEnd(to)', '⇧Tab': 'drawing.goToEnd(none)' },
  ],
  'on its end, and Tab goes on from there': [
    onEnd('to'),
    { ...ENDS, '⇧Tab': 'drawing.goToEnd(from)' },
  ],
  'an end his keys moved, not kept yet': [
    onEnd('to', true),
    {
      ...NONE,
      b:          'modes.goOver()',
      ...ENDS,
      '-':        'drawing.zoom(false)',
      '+':        'drawing.zoom(true)',
      '?':        'keys.toggle()',
      '⇧ArrowUp': 'drawing.pan(ArrowUp)',
      '⇧Tab':     'drawing.goToEnd(from)',
      '⌘a':       'drawing.paintNothing()',
      '⌥Enter':   '·',
      Escape:     'drawing.putBack()',
      f:          'drawing.fit()',
    },
  ],
  'a level, a section': [
    picked('part'),
    { ...CHANGES, Enter: 'drawing.goIn()', '⌥Enter': 'drawing.reword()' },
  ],
  'a design’s screen': [
    picked('screen'),
    { ...CHANGES, Enter: 'drawing.wake()' },
  ],
  'a level that covers what is picked': [
    picked('covered'),
    { Enter: 'drawing.openOver()' },
  ],
  'several parts': [
    picked('several'),
    {
      ...COPIES,
      '⌥ArrowUp': CHANGES[ '⌥ArrowUp' ],
      Backspace:  CHANGES.Backspace,
    },
  ],
  'a part he cut, and none picked': [
    { ...NOTHING, drawing: { ...NOTHING.drawing, hasCut: true } },
    { Escape: 'drawing.endCut()' },
  ],
  'nothing picked':           [ NOTHING, {}],
  'pointing, nothing picked': [
    { ...NOTHING, pointer: { isOn: true } },
    { Escape: 'pointer.end()' },
  ],
  'pointing, a part picked': [
    { ...picked('part'), pointer: { isOn: true } },
    { Enter: 'drawing.pointAtPicked()', Escape: 'pointer.end()' },
  ],
  'a line':                    [ QUESTION, NONE, 'line' ],
  'the list, no comment open': [
    { ...NOTHING, ...LIST },
    { ...STEPS, Escape: 'panel.putAway()' },
  ],
  'the list, a part picked': [
    { ...picked('part'), ...LIST },
    {
      ...STEPS,
      ...CHANGES,
      Enter:    'drawing.goIn()',
      '⌥Enter': 'drawing.reword()',
    },
  ],
  'a question open':      [ QUESTION, ANSWERS ],
  'a plain comment open': [
    SAID,
    { ...ANSWERS, Enter: 'comments.write()', '⌘Enter': '·' },
  ],
  '«?» open over a question': [
    { ...QUESTION, keys: { isOpen: true } },
    { ...ANSWERS, Escape: 'keys.close()' },
  ],
  '«?» open over a line': [
    { ...QUESTION, keys: { isOpen: true } },
    { ...NONE, Escape: 'keys.close()' },
    'line',
  ],
  'a screen awake, he is beside it': [
    AWAKE,
    { Enter: 'drawing.wake()', Escape: 'drawing.letScreenGo()' },
  ],
  'a screen awake, pointing': [
    { ...AWAKE, pointer: { isOn: true } },
    { Enter: 'drawing.pointAtPicked()', Escape: 'pointer.end()' },
  ],
  'a screen awake, a question open': [
    {
      ...QUESTION,
      drawing: { isAwake: true, isHolding: false, picked: undefined },
    },
    { ...ANSWERS, Escape: 'drawing.letScreenGo()' },
  ],
  'a question open, pointing': [
    { ...QUESTION, pointer: { isOn: true } },
    { ...ANSWERS, Escape: 'pointer.end()' },
  ],
  'a question open, a button has the focus': [
    QUESTION,
    { ...ANSWERS, Enter: '·', '⌘Enter': '·' },
    'button',
  ],
  'a part picked, a button has the focus': [
    picked('part'),
    {
      ...COPIES,
      '⌥ArrowUp':  CHANGES[ '⌥ArrowUp' ],
      '⌥⇧ArrowUp': CHANGES[ '⌥⇧ArrowUp' ],
    },
    'button',
  ],
  // nothing but the view changes under his hand
  'a part in his hand, a question open': [
    {
      ...QUESTION,
      drawing: { isAwake: true, isHolding: true, picked: 'part' },
      pointer: { isOn: false },
    },
    {
      ...NONE,
      '-':         BARE[ '-' ],
      '?':         BARE[ '?' ],
      '+':         BARE[ '+' ],
      '⇧ArrowUp':  BARE[ '⇧ArrowUp' ],
      '⌘a':        BARE[ '⌘a' ],
      Escape:      'drawing.putBack()',
      f:           BARE.f,
      '⌥ArrowUp':  'drawing.nudge(ArrowUp)',
      '⌥⇧ArrowUp': 'drawing.stretch(ArrowUp)',
    },
  ],
  'a large picture':                    [ QUESTION, { ...NONE, '⌘a': BARE[ '⌘a' ] }, 'dialog' ],
  'the settings, open over a question': [
    { ...QUESTION, settings: { isOpen: true } },
    { ...NONE, ',': 'settings.toggle()', b: 'modes.goOver()' },
    'dialog',
  ],
  // what he picked stays as it is while he draws
  'a tool on, a part picked': [
    { ...picked('part'), tools: { isDrawing: false, tool: 'box' } },
    { Enter: 'tools.place()', Escape: 'tools.drop()' },
  ],
  'the hand on, a part picked': [
    {
      ...picked('part'),
      tools: { isDrawing: false, isHand: true, tool: undefined },
    },
    {
      ...CHANGES,
      '⌥Enter': 'drawing.reword()',
      Enter:    'drawing.goIn()',
      Escape:   'tools.drop()',
    },
  ],
  'a tool on, a question open': [
    { ...QUESTION, tools: { isDrawing: false, tool: 'box' } },
    {
      ...ANSWERS,
      Enter:  'tools.place()',
      Escape: 'tools.drop()',
    },
  ],
  'a tool on, its button has the focus': [
    { ...NOTHING, tools: { isDrawing: false, tool: 'box' } },
    { Escape: 'tools.drop()' },
    'button',
  ],
  'a tool on, he is in a line': [
    { ...QUESTION, tools: { isDrawing: false, tool: 'box' } },
    NONE,
    'line',
  ],
  'a tool on, a screen awake': [
    { ...AWAKE, tools: { isDrawing: false, tool: 'box' } },
    { Enter: 'tools.place()', Escape: 'tools.drop()' },
  ],
  'a shape under his pen, a question open': [
    { ...QUESTION, tools: { isDrawing: true, tool: 'box' } },
    {
      ...NONE,
      '-':        BARE[ '-' ],
      '?':        BARE[ '?' ],
      '+':        BARE[ '+' ],
      '⇧ArrowUp': BARE[ '⇧ArrowUp' ],
      '⌘a':       'drawing.paintNothing()',
      Escape:     'tools.dropShape()',
      f:          BARE.f,
    },
  ],
};

const pressOf = (said: string, more: Partial<Press> = {}): Press => ({
  hasAlt:      said.includes('⌥'),
  hasCommand:  said.includes('⌘'),
  hasShift:    said.includes('⇧'),
  isAgain:     false,
  isUnderHint: false,
  key:         said.replace(/^[⇧⌘⌥]+/u, ''),
  on:          'page',
  ...more,
});
const says = (press: Press, now: Now) => {
  const act = actOf(press, now);
  if (!act) return '·';
  const [ part, does, ...given ] = act;

  return `${ part }.${ does }(${ given.join(', ') })`;
};
const rowOf = (now: Now, more: Partial<Press>): Row =>
  Object.fromEntries(
    KEYS.map((key) => [ key, says(pressOf(key, more), now) ]),
  ) as Row;

/** ⌘A picks nothing under these, ⌘C, ⌘X and ⌘D copy nothing and ⌘V pastes nothing, and the browser does not either */
const HAS_MORE_ON_TOP: ReadonlySet<string> = new Set([
  'an end his keys moved, not kept yet',
  'pointing, nothing picked',
  'pointing, a part picked',
  '«?» open over a question',
  'a screen awake, he is beside it',
  'a screen awake, pointing',
  'a screen awake, a question open',
  'a question open, pointing',
  'a part in his hand, a question open',
  'a large picture',
  'the settings, open over a question',
  'a tool on, a part picked',
  'a tool on, a question open',
  'a tool on, its button has the focus',
  'a tool on, a screen awake',
  'a shape under his pen, a question open',
]);

describe('who has which key on a drawing', () => {
  it.each(Object.entries(STATES))('%s', (name, [ now, other, on = 'page' ]) => {
    expect(rowOf(now, { on })).toEqual({
      ...BARE,
      ...other,
      ...(HAS_MORE_ON_TOP.has(name) && {
        '⌘a': 'drawing.paintNothing()',
        '⌘c': '·',
        '⌘d': 'drawing.paintNothing()',
        '⌘v': '·',
        '⌘x': '·',
      }),
    });
  });

  it.each(Object.entries(STATES))(
    '⇧Enter does what Enter does: %s',
    (_, [ now, , on = 'page' ]) => {
      expect(says(pressOf('⇧Enter', { on }), now)).toBe(
        says(pressOf('Enter', { on }), now),
      );
    },
  );

  it('a key that is held down moves and answers nothing', () => {
    expect(rowOf(QUESTION, { isAgain: true })).toEqual({
      ...BARE,
      a:      '·',
      b:      '·',
      h:      '·',
      '?':    '·',
      ',':    '·',
      '⌘v':   '·',
      '⌘z':   '·',
      '⇧⌘z':  '·',
      c:      '·',
      Escape: 'panel.putAway()',
      j:      '·',
      k:      '·',
      l:      '·',
      m:      '·',
      n:      '·',
      o:      '·',
      p:      '·',
      r:      '·',
      s:      '·',
      t:      '·',
      v:      '·',
    });
  });

  it('`,` held down shuts the settings no more than it opens them, and `b` goes over once', () => {
    const now = { ...QUESTION, settings: { isOpen: true } };
    const held = rowOf(now, { isAgain: true, on: 'dialog' });
    expect([ held[ ',' ], held.b ]).toEqual([ '·', '·' ]);
  });

  it('words he selected on the page are what ⌘C copies', () => {
    expect(rowOf(picked('part'), { hasSelection: true })).toEqual({
      ...rowOf(picked('part'), {}),
      '⌘c': '·',
      '⌘x': '·',
    });
  });

  it('Tab goes from the picked part onto its arrow, once the focus is in the drawing and nothing else is open', () => {
    const drawing = { ...picked('words').drawing, hasArrows: true };
    const tab = (more: object, isInDrawing = true) =>
      says({ ...pressOf('Tab'), isInDrawing }, {
        ...NOTHING,
        drawing,
        ...more,
      } as Now);
    expect(tab({})).toBe('drawing.goToArrow()');
    expect([
      tab({}, false),
      tab({ comments: { open: 'says' } }),
      tab({ drawing: { ...drawing, hasArrows: false } }),
      tab({ pointer: { isOn: true } }),
    ]).toEqual([ '·', '·', '·', '·' ]);
    // from the arrow on it goes to its ends, and from outside through the page all the same
    const onArrow = { drawing: onEnd('none').drawing };
    expect([ tab(onArrow), tab(onArrow, false) ]).toEqual([
      'drawing.goToEnd(from)',
      '·',
    ]);
  });

  it('Esc puts a link’s hint away, and nothing under it', () => {
    expect(rowOf(QUESTION, { isUnderHint: true })).toEqual({
      ...BARE,
      ...ANSWERS,
      Escape: '·',
    });
  });

  it('in the lens nobody draws, and the letters alone are the comment’s', () => {
    const { drawing: _drawing, tools: _tools, ...lens } = QUESTION as Now;
    expect(
      [ 'a', 'r', 'o', 's', 'v' ].map((key) => says(pressOf(key), lens)),
    ).toEqual([ 'comments.replay()', 'comments.resolve()', '·', '·', '·' ]);
  });

  it('with ⌘ or ⌥ every other key is the browser’s', () => {
    const theirs = [
      '⌘c',
      '⌘,',
      '⌥,',
      '⌘b',
      '⌥b',
      '⇧⌘a',
      '⌘r',
      '⌘ArrowUp',
      '⌥Enter',
      '⌥x',
      '⌥⌘z',
    ];
    const { drawing: _drawing, ...lens } = QUESTION;
    expect(says(pressOf('⌘z'), lens)).toBe('·');

    expect(theirs.map((key) => says(pressOf(key), QUESTION))).toEqual(
      theirs.map(() => '·'),
    );
  });
});

/** an arrow is on the picked part, or he stands on it: Tab goes there */
const BY_TAB: Now = {
  ...NOTHING,
  drawing: {
    hasArrows: true,
    isAwake:   false,
    isHolding: false,
    picked:    'words',
  },
};
/** the open comment, in the lens */
const LENS: readonly Now[] = [
  QUESTION,
  SAID,
  STATES[ 'pointing, nothing picked' ]![ 0 ],
].map(({ comments = { open: undefined }, keys, panel, pointer }) => ({
  comments,
  keys,
  modes:    { isThere: true },
  numbers:  { isThere: true },
  panel,
  pointer,
  settings: { isOpen: false },
  tabs:     { hasDecisions: true },
}));
const NAMES: Record<string, string> = {
  arrows: 'ArrowUp',
  esc:    'Escape',
  tab:    'Tab',
  '⌫':    'Backspace',
  '⏎':    'Enter',
  '←→':   'ArrowLeft',
  '↑↓':   'ArrowUp',
};
/** as the list writes it, `⌥ ⇧ arrows`, and as a press is said here, `⌥⇧ArrowUp` */
const listed = (page: KeyPage) =>
  listOf(page)
    .flatMap(({ rows }) => rows.map(([ press ]) => press))
    .filter((press) => !/click|drag/u.test(press))
    .flatMap((press) => (press === '1–9' ? [ ...'123456789' ] : [ press ]))
    .map((press) =>
      press
        .split(' ')
        .map((cap) => (/^[↑←]/u.test(cap) ? cap : (NAMES[ cap ] ?? cap)))
        .join(''),
    );
/** the focus is in the panel's list */
const inList = (key: string, now: Now) =>
  says(
    { ...pressOf(key), isInDrawing: false, isInList: true },
    {
      ...now,
      rows: { isThere: true },
    },
  );
/** what the arrow keys do there, as the list writes it */
const OF_ROWS = [ '←→', '↑↓' ];
const EVERY_KEY = [
  'ArrowUp',
  'Backspace',
  'Enter',
  'Escape',
  'Tab',
  'Delete',
  // each sign of a keyboard; a capital is its letter with ⇧
  ...Array.from({ length: 94 }, (_, at) => String.fromCodePoint(33 + at)),
].filter((key) => key.length > 1 || key === key.toLowerCase());
const HELD = [ '', '⇧', '⌘', '⌥', '⇧⌘', '⌥⇧', '⌥⌘', '⌥⇧⌘' ];
/** the keys this page answers, in one state or another; with ⇧, ⌘ or ⌥ only if it does something else then */
const answered = (states: readonly Now[]) =>
  EVERY_KEY.flatMap((key) =>
    HELD.map((held) => held + key).filter((press) =>
      states.some((now) => {
        const does = (one: string) =>
          says({ ...pressOf(one), isInDrawing: true }, now);
        const it = does(press);

        return (
          it !== '·' &&
          it !== 'drawing.paintNothing()' &&
          [ ...'⇧⌘⌥' ].every(
            (one) =>
              !press.includes(one) || it !== does(press.replace(one, '')),
          )
        );
      }),
    ),
  );
/** answered and not in the list: what shows it, the second name of a key that is there, the way back of Tab, and what only an arrow’s end hears */
const UNLISTED = [ '?', '=', '_', 'Delete', '⌥Backspace', '⌥Delete', '⇧Tab' ];

describe('what «?» says, against the keys the page answers', () => {
  const inOrder = (keys: readonly string[]) => [ ...new Set(keys) ].toSorted();

  it('on a drawing', () => {
    const states = Object.values(STATES).map(([ now ]) => now);
    expect(inOrder([ ...listed('blueprint'), ...UNLISTED ])).toEqual(
      inOrder([ ...answered([ ...states, BY_TAB ]), ...OF_ROWS ]),
    );
  });

  it('on the comments of a design', () => {
    expect(inOrder([ ...listed('comments'), '?' ])).toEqual(
      inOrder([ ...answered(LENS), ...OF_ROWS ]),
    );
  });

  it('on the decisions of a design', () => {
    expect(inOrder([ ...listed('decisions'), '?' ])).toEqual(
      inOrder([
        ...answered([ DECISIONS, { ...DECISIONS, pointer: { isOn: true } }]),
        ...OF_ROWS,
      ]),
    );
  });

  it('on the two lists', () => {
    expect(inOrder(listed('list'))).toEqual(
      inOrder(
        answered([
          {
            keys:     { isOpen: false },
            modes:    { isThere: true },
            settings: { isOpen: false },
          },
          { keys: { isOpen: true } },
        ]),
      ),
    );
  });
});

const DECISIONS: Now = {
  decisions: { open: 'to tick' },
  keys:      { isOpen: false },
  modes:     { isThere: true },
  numbers:   { isThere: true },
  panel:     { isAway: false },
  pointer:   { isOn: false },
  screens:   { isLive: false },
  settings:  { isOpen: false },
  tabs:      { hasDecisions: true },
};
/** what each key does with a decision open; one that is not here does nothing of ours */
const ASKED = {
  ',':      'settings.toggle()',
  '?':      'keys.toggle()',
  '0':      'decisions.pick(you decide)',
  '1':      'decisions.pick(0)',
  '9':      'decisions.pick(8)',
  c:        'pointer.toggle()',
  d:        'tabs.openDecisions()',
  Enter:    'decisions.tick(false)',
  j:        'decisions.step(1)',
  k:        'decisions.step(-1)',
  m:        'tabs.openComments()',
  n:        'numbers.toggle()',
  b:        'modes.goOver()',
  p:        'panel.toggle()',
  s:        'decisions.toggleSettled()',
  '⌘Enter': 'decisions.tick(true)',
};
const { '⌘Enter': _send, Enter: _tick, ...ANSWERED } = ASKED;
const { '0': _none, '1': _first, '9': _last, ...STEPPED } = ANSWERED;

describe('who has which key beside the decisions', () => {
  const does = (now: Now, more: Partial<Press> = {}) =>
    Object.fromEntries(
      [ ...KEYS, '0', '1', '9', '⇧Enter' ]
        .map((key) => [ key, says(pressOf(key, more), now) ])
        .filter(([ key, act ]) => act !== '·' && key !== '⇧Enter'),
    );

  it.each<[string, Partial<Now>, object, Partial<Press>?]>([
    [ 'one he can tick', {}, ASKED ],
    [
      'one he answered, with no new words',
      { decisions: { open: 'answered' } },
      { ...ANSWERED, '⌘Enter': 'decisions.tick(true)' },
    ],
    [ 'none open, or a locked one', { decisions: { open: undefined } }, STEPPED ],
    [ 'a line', {}, {}, { on: 'line' }],
    // with the gear open his answer went out from behind it
    [ 'a window over it', {}, {}, { on: 'dialog' }],
    [
      'a button or a switch has the focus',
      {},
      { ...ANSWERED, '⌘Enter': 'decisions.tick(true)' },
      { on: 'button' },
    ],
    [ 'a key held down', {}, {}, { isAgain: true }],
    [
      'pointing',
      { pointer: { isOn: true } },
      { ...ASKED, Escape: 'pointer.end()' },
    ],
    [
      'a live screen, the focus beside it',
      { screens: { isLive: true } },
      { ...ASKED, Escape: 'screens.letGo()' },
    ],
    [
      'an open comment with its line, and nothing else that hears it',
      { tie: { isOn: true } },
      { ...ASKED, Escape: 'tie.hide()' },
    ],
    [
      'the same under the pointer and a live screen',
      {
        pointer: { isOn: true },
        screens: { isLive: true },
        tie:     { isOn: true },
      },
      { ...ASKED, Escape: 'pointer.end()' },
    ],
    [
      'the same in a live screen’s page',
      { screens: { isLive: true }, tie: { isOn: true } },
      { ...ASKED, Escape: 'screens.letGo()' },
    ],
    [
      '«?» open over a live screen',
      { keys: { isOpen: true }, screens: { isLive: true } },
      { ...ASKED, Escape: 'keys.close()' },
    ],
    [
      'the panel away, and the decisions with it',
      { decisions: undefined, panel: { isAway: true } },
      {
        ',': 'settings.toggle()',
        '?': 'keys.toggle()',
        c:   'pointer.toggle()',
        d:   'tabs.openDecisions()',
        j:   'panel.toggle()',
        k:   'panel.toggle()',
        m:   'tabs.openComments()',
        n:   'numbers.toggle()',
        b:   'modes.goOver()',
        p:   'panel.toggle()',
      },
    ],
  ])('%s', (_, now, expected, more) => {
    expect(does({ ...DECISIONS, ...now }, more)).toEqual(expected);
  });
});

describe('the arrow keys in the list of the panel', () => {
  const four = [ 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight' ];
  const walk = [
    'rows.walk(-1)',
    'rows.walk(1)',
    'rows.fold()',
    'rows.unfold()',
  ];

  it('walk and fold, beside a drawing too', () => {
    for (const now of [ DECISIONS, ...LENS, BY_TAB, onEnd('from') ])
      expect(four.map((key) => inList(key, now))).toEqual(walk);
  });

  it('are the line’s in a line, the browser’s with a sign, and nobody’s outside of it', () => {
    const now = { ...DECISIONS, rows: { isThere: true } } as const;
    const isInList = true;
    expect(
      four.flatMap((key) => [
        says({ ...pressOf(key, { on: 'line' }), isInList }, now),
        says({ ...pressOf(`⌘${ key }`), isInList }, now),
        says(pressOf(key), now),
      ]),
    ).toEqual(Array.from({ length: 12 }, () => '·'));
  });
});

describe('a key is changed in its row alone', () => {
  const states = [
    ...Object.values(STATES),
    [ BY_TAB, {}] as const,
    [ DECISIONS, {}] as const,
    ...LENS.map((now) => [ now, {}] as const),
  ];
  /** what each state does with a press of this row */
  const all = (act: (typeof TABLE)[ number ][ 'act' ], key?: string) =>
    states.map(([ now, , on = 'page' ]) => {
      const caps = capsOf(act, now.tools !== undefined);
      const press = [ ...caps.slice(0, -1), key ?? caps.at(-1) ?? '' ]
        .map((cap) => (cap === '1–9' ? '1' : (NAMES[ cap ] ?? cap)))
        .join('');

      return act === 'walkRows' || act === 'foldRow'
        ? inList(press, now)
        : says({ ...pressOf(press, { on }), isInDrawing: true }, now);
    });

  it.each(
    TABLE.filter(({ press }) => !/click|drag/u.test(press)).map(
      (row) => [ row.act, row ] as const,
    ),
  )('%s', (act, row) => {
    const pages = [ 'decisions', 'blueprint', 'comments', 'list' ] as const;
    const was = row.press;
    const caps = was.split(' ');
    const next = [ ...caps.slice(0, -1), '§' ].join(' ');
    const before = all(act);
    const lists = pages.map((page) => JSON.stringify(listOf(page)));
    const event = {
      altKey:  false,
      code:    '',
      ctrlKey: false,
      key:     '§',
      metaKey: false,
    };
    Object.assign(row, { press: next });
    try {
      // an arrow and a digit say which, and `§` can't: there the old key is what stops
      const isOne = !/arrows|1–9|→|↓/u.test(was);
      const after = all(act, isOne ? undefined : caps.at(-1));
      const isLine = act === 'save' || act === 'newLine';
      expect(
        isLine
          ? isKeyOf({ ...event, shiftKey: act === 'newLine' }, act)
          : before.some(
              (one, at) => one !== '·' && (after[ at ] === one) === isOne,
            ),
      ).toBe(true);
      expect(hintOf(act)).toBe(next.replaceAll(' ', ''));

      for (const [ at, page ] of pages.entries())
        expect(JSON.stringify(listOf(page)) !== lists[ at ]).toBe(
          'on' in row && page in row.on,
        );
    } finally {
      Object.assign(row, { press: was });
    }
  });
});

it('the digit on an option is the key that picks it', () => {
  expect(
    keysOf('option').map((digit) =>
      actOf({ ...pressOf(digit, {}), isInDrawing: false }, DECISIONS),
    ),
  ).toEqual(keysOf('option').map((_, index) => [ 'decisions', 'pick', index ]));
});

it('these keys alone work from inside a live screen, and none of them answers', () => {
  expect(EVERY_KEY.filter(goesOutOfScreen).toSorted().join(' ')).toBe(
    ', ? b c d j k m n p s',
  );
});

type Row = Record<Key, string>;
