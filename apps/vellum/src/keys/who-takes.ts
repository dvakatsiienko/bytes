/**
 * Who has a key: the takers from the top, the first that wants it has it. None
 * says that nobody of ours does, so it stays with the element or the browser.
 */
export const actOf = (press: Press, now: Now): Act | undefined => {
  for (const take of TAKERS) {
    const taken = take(press, now);
    if (taken) return taken === 'its own' ? undefined : taken;
  }

  return undefined;
};

/** ⌘A picks all parts of the level he is in and ⌘D copies what is picked; the browser would paint the words of a drawing and keep a bookmark, so it gets neither, whatever is open over it. ⌘C, ⌘X and ⌘V are for parts where nothing else has a use for them. In a line all of them are as ever */
const ofPicked: Taker = (
  { hasAlt, hasCommand, hasSelection, hasShift, isAgain, key, on },
  now,
) => {
  const { drawing: blueprint, keys, pointer, tools } = now;
  if (!blueprint || !hasCommand || hasAlt || hasShift) return undefined;
  if (!'acdvx'.includes(key) || on === 'line') return undefined;
  const isBusy =
    on === 'dialog' ||
    keys?.isOpen ||
    blueprint.isAwake ||
    blueprint.isHolding ||
    pointer?.isOn ||
    tools?.isDrawing ||
    tools?.tool;

  const hasPicked =
    blueprint.picked !== undefined && blueprint.picked !== 'covered';
  if (key === 'c' || key === 'x')
    return isBusy || !hasPicked || hasSelection || isAgain
      ? undefined
      : [ 'drawing', key === 'c' ? 'copy' : 'cut' ];
  if (key === 'v') return isBusy || isAgain ? undefined : [ 'drawing', 'paste' ];
  if (isBusy) return [ 'drawing', 'paintNothing' ];
  if (key === 'a') return [ 'drawing', 'pickAll' ];

  // held down it would make a heap of them
  return [ 'drawing', hasPicked && !isAgain ? 'duplicate' : 'paintNothing' ];
};

const dialog: Taker = ({ on }) => (on === 'dialog' ? 'its own' : undefined);

/** Esc puts a hint away, which hears of it after us */
const hint: Taker = ({ isUnderHint, key }) =>
  isUnderHint && key === 'Escape' ? 'its own' : undefined;

/** `?` shows the keys and puts them away; Esc is for them, and for nothing under them, a line too */
const shownKeys: Taker = ({ hasCommand, isAgain, key, on }, { keys }) => {
  if (!keys) return undefined;
  if (key === 'Escape' && keys.isOpen) return [ 'keys', 'close' ];

  return key === '?' && on !== 'line' && !isAgain && !hasCommand
    ? [ 'keys', 'toggle' ]
    : undefined;
};

/** letters are words there, and every other key is the line's too */
const line: Taker = ({ on }) => (on === 'line' ? 'its own' : undefined);

/** in the panel of the picked part the arrow keys walk, and Enter picks */
const panelOfPart: Taker = ({ hasAlt, hasCommand, key, on }) => {
  if (on !== 'panel') return undefined;
  if (key === 'Escape' || (key === '.' && !hasAlt && !hasCommand))
    return [ 'drawing', 'leavePanel' ];

  return isWay(key) || OWN.has(key) ? 'its own' : undefined;
};
const OWN = new Set([ ' ', 'Backspace', 'Delete', 'Enter', 'Tab' ]);

/** a focused button or link takes Enter as its own press */
const button: Taker = ({ key, on }) =>
  on === 'button' && key === 'Enter' ? 'its own' : undefined;

/** with ⌘ or ⌥ a key is the browser's, but for the one that sends and those that change a drawing */
const command: Taker = (press, now) => {
  const { hasAlt, hasCommand, isAgain, key } = press;
  const { comments, drawing: blueprint, pointer, tools } = now;
  // of a closed level ⏎ alone opens it
  if (key === 'Enter' && hasAlt && !hasCommand && blueprint)
    return !isAgain &&
      (blueprint.picked === 'part' || blueprint.picked === 'words') &&
      !blueprint.isAwake &&
      !pointer?.isOn &&
      !tools?.tool
      ? [ 'drawing', 'reword' ]
      : 'its own';
  const changes = now.drawing && changing(press, now);
  if (changes) return changes;
  const sends = key === 'Enter' && hasCommand && !hasAlt && !isAgain;
  if (sends && comments?.open === 'asks') return [ 'comments', 'tick', true ];

  return hasAlt || hasCommand ? 'its own' : undefined;
};

/** he is on an end of the picked arrow: the arrow keys move that, and Tab goes from the one to the other and on */
const arrowEnd: Taker = (press, { drawing: blueprint }) => {
  const { hasAlt, hasCommand, hasShift, isAgain, isInDrawing, key, on } = press;
  if (!blueprint?.end || on !== 'page' || hasCommand) return undefined;
  const { end, isHolding } = blueprint;
  if (key === 'Tab') {
    // his mouse has one, and there is no way from it; from outside of the drawing it goes through the page
    if (hasAlt || (end === 'none' && (hasShift || isHolding || !isInDrawing)))
      return undefined;
    const next = hasShift ? BEFORE[ end ] : AFTER[ end ];

    return next ? [ 'drawing', 'goToEnd', next ] : 'its own';
  }
  if (end === 'none') return undefined;
  if (isWay(key))
    return hasAlt
      ? [ 'drawing', 'moveEnd', hasShift ? 'toMiddle' : 'alongOutline', key ]
      : hasShift
        ? undefined
        : [ 'drawing', 'moveEnd', 'toPart', key ];

  switch (key) {
    case 'Backspace':
    case 'Delete':
      return hasAlt && !isAgain ? [ 'drawing', 'freeEnd' ] : 'its own';
    case 'Enter':
      return hasAlt ? undefined : isAgain ? 'its own' : [ 'drawing', 'putEnd' ];
    case 'Escape':
      return isHolding ? undefined : [ 'drawing', 'goToEnd', 'none' ];
    default:
      return undefined;
  }
};
const AFTER = { from: 'to', none: 'from', to: undefined } as const;
const BEFORE = { from: 'none', none: undefined, to: 'from' } as const;

/** a part is in his hand: Esc puts it back, the view goes on moving, and nothing else is to change under it */
const holding: Taker = (press, now) => {
  if (!now.drawing?.isHolding) return undefined;
  if (press.key === 'Escape') return [ 'drawing', 'putBack' ];
  if (press.hasAlt && isWay(press.key))
    return changing(press, now) ?? 'its own';
  if (press.hasCommand || press.hasAlt) return 'its own';
  const act = drawing(press, now);

  return act && VIEW.has(act[ 1 ] as string) ? act : 'its own';
};
const VIEW = new Set([ 'fit', 'pan', 'zoom' ]);

/** a shape he has not let go of: Esc drops it, and the view goes on moving */
const shape: Taker = (press, now) => {
  if (!now.tools?.isDrawing) return undefined;
  if (press.key === 'Escape') return [ 'tools', 'dropShape' ];
  if (press.hasCommand || press.hasAlt) return 'its own';
  const act = drawing(press, now);

  return act && VIEW.has(act[ 1 ] as string) ? act : 'its own';
};

/** a tool is on: Enter draws without a mouse, Esc puts it down, the hand too */
const tool: Taker = ({ isAgain, key }, { tools }) => {
  if (key === 'Escape' && (tools?.tool || tools?.isHand))
    return [ 'tools', 'drop' ];
  if (!tools?.tool) return undefined;
  if (key !== 'Enter') return undefined;

  return isAgain ? 'its own' : [ 'tools', 'place' ];
};

/** each tool by its letter */
const letters: Taker = ({ hasShift, isAgain, key }, { tools }) => {
  if (!tools || isAgain || hasShift) return undefined;
  if (key === 'v') return [ 'tools', 'select' ];
  if (key === 'h') return [ 'tools', 'pick', 'hand' ];
  const [ tool ] = TOOLS.find(([ , letter ]) => letter === key) ?? [];

  return tool && [ 'tools', 'pick', tool ];
};
/** what he draws with, and the letter of each */
export const TOOLS = [
  [ 'box', 'r' ],
  [ 'circle', 'o' ],
  [ 'section', 's' ],
  [ 'arrow', 'a' ],
  [ 'line', 'l' ],
  [ 'text', 't' ],
] as const;
export type Tool = (typeof TOOLS)[ number ][ 0 ];
/** or the hand, that moves the view and no part */
export type Mode = Tool | 'hand';
/** both join two parts: a line is an arrow with no head */
export type ArrowTool = Extract<Tool, 'arrow' | 'line'>;
export const isArrowTool = (tool: Tool | undefined): tool is ArrowTool =>
  tool === 'arrow' || tool === 'line';

const changing: Taker = (
  { hasAlt, hasCommand, hasShift, isAgain, key },
  { drawing: blueprint, pointer, tools },
) => {
  if (key === 'z' && hasCommand && !hasAlt)
    return isAgain ? 'its own' : [ 'drawing', hasShift ? 'redo' : 'undo' ];

  return isWay(key) &&
    hasAlt &&
    !hasCommand &&
    blueprint?.picked &&
    blueprint.picked !== 'covered' &&
    (blueprint.isHolding || !blueprint.isAwake) &&
    !pointer?.isOn &&
    !tools?.tool &&
    // several have no one size
    !(hasShift && blueprint.picked === 'several')
    ? [ 'drawing', hasShift ? 'stretch' : 'nudge', key ]
    : undefined;
};

const pointing: Taker = ({ key }, { drawing, pointer }) => {
  if (!pointer?.isOn) return undefined;
  if (key === 'Escape') return [ 'pointer', 'end' ];

  return key === 'Enter' &&
    drawing?.picked !== undefined &&
    drawing.picked !== 'several'
    ? [ 'drawing', 'pointAtPicked' ]
    : undefined;
};

/** the comment that is open, its list in sight: with the list away it is not there to be answered */
const comment: Taker = ({ hasShift, isAgain, key }, { comments, tools }) => {
  if (isAgain || !comments?.open) return undefined;
  if (key === 'Enter')
    return comments.open === 'asks'
      ? [ 'comments', 'tick', false ]
      : [ 'comments', 'write' ];
  // where he draws, the letters alone are the tools'
  if (tools && !hasShift) return undefined;
  if (key === 'a') return [ 'comments', 'replay' ];

  return key === 'r' ? [ 'comments', 'resolve' ] : undefined;
};

/** a screen that runs while he is beside it */
const awake: Taker = ({ key }, { drawing }) =>
  key === 'Escape' && drawing?.isAwake ? [ 'drawing', 'letScreenGo' ] : undefined;

/** what he cut stays where it is */
const cut: Taker = ({ key }, { drawing }) =>
  key === 'Escape' && drawing?.hasCut ? [ 'drawing', 'endCut' ] : undefined;

const list: Taker = ({ isAgain, key }, { comments, drawing, panel }) => {
  // Esc steps out of what is picked first
  if (key === 'Escape' && drawing && drawing.picked === undefined)
    return panel && !panel.isAway ? [ 'panel', 'putAway' ] : undefined;
  if (isAgain || (key !== 'j' && key !== 'k')) return undefined;
  // it steps nowhere unseen: with the panel away its keys show it first
  if (panel?.isAway) return [ 'panel', 'toggle' ];

  return comments ? [ 'comments', 'step', key === 'j' ? 1 : -1 ] : undefined;
};

const drawing: Taker = ({ hasShift, isAgain, isInDrawing, key, on }, now) => {
  if (!now.drawing) return undefined;
  if (key === 'Tab')
    // from outside of it the first one goes into the drawing, and what he picked stays picked
    return isInDrawing &&
      on === 'page' &&
      !hasShift &&
      now.drawing.hasArrows &&
      !now.comments?.open &&
      !now.pointer?.isOn &&
      !now.tools?.tool
      ? [ 'drawing', 'goToArrow' ]
      : undefined;
  if (isWay(key)) return [ 'drawing', hasShift ? 'pan' : 'walk', key ];

  switch (key) {
    case '+':
    case '=':
      return [ 'drawing', 'zoom', true ];
    case '-':
    case '_':
      return [ 'drawing', 'zoom', false ];
    case 'f':
      return [ 'drawing', 'fit' ];
    case '.':
      return now.drawing.hasPanel ? [ 'drawing', 'goToPanel' ] : undefined;
    case 'x':
      return [ 'drawing', hasShift ? 'closeAll' : 'closeOne' ];
    case 'Backspace':
    case 'Delete':
      // never what he does not see or what runs, and not while a comment is what he looks at or a button has the focus
      return !isAgain &&
        on !== 'button' &&
        now.drawing.picked &&
        now.drawing.picked !== 'covered' &&
        !now.drawing.isAwake &&
        !now.pointer?.isOn &&
        !now.tools?.tool &&
        !now.comments?.open
        ? [ 'drawing', 'remove' ]
        : undefined;
    case 'Escape':
      return [ 'drawing', 'stepOut' ];
    case 'Enter':
      return now.drawing.picked === undefined ||
        now.drawing.picked === 'several' ||
        (isAgain && now.drawing.picked === 'words')
        ? undefined
        : [ 'drawing', ENTER[ now.drawing.picked ] ];
    default:
      return undefined;
  }
};
const ENTER = {
  screen:  'wake',
  covered: 'openOver',
  part:    'goIn',
  words:   'reword',
} as const;

const page: Taker = ({ isAgain, key }, now) => {
  if (isAgain) return undefined;
  if (key === 'c' && now.pointer) return [ 'pointer', 'toggle' ];

  return key === 'p' && now.panel ? [ 'panel', 'toggle' ] : undefined;
};

/** what lies on top comes first */
const TAKERS: readonly Taker[] = [
  ofPicked,
  dialog,
  hint,
  shownKeys,
  arrowEnd,
  holding,
  shape,
  line,
  panelOfPart,
  button,
  command,
  tool,
  pointing,
  comment,
  awake,
  cut,
  list,
  drawing,
  letters,
  page,
];

export type Way = 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp';
const isWay = (key: string): key is Way =>
  key === 'ArrowDown' ||
  key === 'ArrowLeft' ||
  key === 'ArrowRight' ||
  key === 'ArrowUp';

/** what an arrow key does to an end: another part, a step along the outline, or the next of the five points */
export type EndMove = 'alongOutline' | 'toMiddle' | 'toPart';

type Taker = (press: Press, now: Now) => Act | 'its own' | undefined;

export interface Press {
  hasAlt:        boolean;
  hasCommand:    boolean;
  /** words on the page are selected */
  hasSelection?: boolean;
  hasShift:      boolean;
  /** the key is held down */
  isAgain:       boolean;
  /** the drawing itself has the focus, or something in it */
  isInDrawing?:  boolean;
  /** a link's hint is open, with its whole address */
  isUnderHint:   boolean;
  /** a letter is small, with Shift too */
  key:           string;
  on:            'button' | 'dialog' | 'line' | 'page' | 'panel';
}

/** each part of a page that takes keys: how it stands, which says whether a key is for it, and what it does with one */
export interface KeyParts {
  comments: {
    does: {
      replay:  () => void;
      resolve: () => void;
      step:    (direction: -1 | 1) => void;
      tick:    (sendNow: boolean) => void;
      /** into the line under the open one */
      write:   () => void;
    };
    /** the open one, and whether it asks */
    is: { open: 'asks' | 'says' | undefined };
  };
  drawing: {
    does: {
      closeAll:      () => void;
      closeOne:      () => void;
      /** what is picked goes with the browser's own copy, which comes right after */
      copy:          () => void;
      /** the same, and it is to be moved */
      cut:           () => void;
      /** a copy of what is picked, beside it */
      duplicate:     () => void;
      /** what he cut stays where it is */
      endCut:        () => void;
      fit:           () => void;
      /** the layout picks that place again */
      freeEnd:       () => void;
      goIn:          () => void;
      /** from the picked part onto the first of its arrows */
      goToArrow:     () => void;
      /** what can be set on the picked part */
      goToPanel:     () => void;
      leavePanel:    () => void;
      /** onto a grip of the picked arrow, or back to the arrow */
      goToEnd:       (end: 'from' | 'none' | 'to') => void;
      letScreenGo:   () => void;
      moveEnd:       (does: EndMove, way: Way) => void;
      /** the picked part, one step of the grid that way */
      nudge:         (way: Way) => void;
      openOver:      () => void;
      /** the browser would paint every word on the page, or keep a bookmark */
      paintNothing:  () => void;
      pan:           (way: Way) => void;
      /** and comes back with its paste */
      paste:         () => void;
      /** every part of the level he is in */
      pickAll:       () => void;
      pointAtPicked: () => void;
      /** the part in his hand is where it was */
      putBack:       () => void;
      /** the end stays where his keys brought it */
      putEnd:        () => void;
      redo:          () => void;
      /** the picked part goes, with all that is in it */
      remove:        () => void;
      /** a line for the words of the picked part */
      reword:        () => void;
      stepOut:       () => void;
      /** the picked part larger or smaller, one step of the grid that way */
      stretch:       (way: Way) => void;
      /** the last edit of his own, in whichever tab */
      undo:          () => void;
      wake:          () => void;
      walk:          (way: Way) => void;
      zoom:          (isIn: boolean) => void;
    };
    is: {
      /** which end of the picked arrow he is on by keys; none at all when it has no grips now */
      end?:       'from' | 'none' | 'to' | undefined;
      /** an arrow is on the picked part */
      hasArrows?: boolean;
      /** something stands dimmed until he pastes it */
      hasCut?:    boolean;
      hasPanel?:  boolean;
      isAwake:    boolean;
      /** he holds a part */
      isHolding:  boolean;
      /** `covered`: away in a closed level; `several`: more than one part; `words`: nothing is ever in it but words */
      picked:     'screen' | 'covered' | 'part' | 'several' | 'words' | undefined;
    };
  };
  keys: {
    does: { close: () => void; toggle: () => void };
    is:   { isOpen: boolean };
  };
  panel: {
    does: { putAway: () => void; toggle: () => void };
    is:   { isAway: boolean };
  };
  pointer: {
    does: { end: () => void; toggle: () => void };
    is:   { isOn: boolean };
  };
  tools: {
    does: {
      /** back to picking parts, and what he made last stays picked */
      drop:      () => void;
      dropShape: () => void;
      pick:      (mode: Mode) => void;
      /** a shape in the middle of what he sees; an arrow from the part he picked, then to one */
      place:     () => void;
      /** back to picking parts: what the tool made and he did not press is picked no more */
      select:    () => void;
    };
    is: {
      /** his hand draws a shape right now */
      isDrawing: boolean;
      isHand?:   boolean;
      tool:      Tool | undefined;
    };
  };
}
export type KeyPart = keyof KeyParts;

/** how each part that is on the page stands right now */
export type Now = { [Part in KeyPart]?: KeyParts[ Part ][ 'is' ] | undefined };

type Does<Part extends KeyPart> = KeyParts[ Part ][ 'does' ];
/** whose act it is, which one, and with what */
export type Act = {
  [Part in KeyPart]: {
    [Name in keyof Does<Part>]: Does<Part>[ Name ] extends (
      ...given: infer Given
    ) => void
      ? readonly [Part, Name, ...Given]
      : never;
  }[ keyof Does<Part> ];
}[ KeyPart ];
