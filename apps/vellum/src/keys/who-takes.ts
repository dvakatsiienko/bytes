import { isKey, keysOf, wayOf } from '@/keys/table.ts';
import type { KeyAct, Pressed, Way } from '@/keys/table.ts';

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
const ofPicked: Taker = (press, now) => {
  const { hasSelection, isAgain, on } = press;
  const { drawing: blueprint, keys, pointer, tools } = now;
  if (!blueprint || press.hasAlt || press.hasShift || on === 'line')
    return undefined;
  const act = OF_PICKED.find((one) => isKey(press, one));
  if (!act) return undefined;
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
  if (act === 'copy' || act === 'cut')
    return isBusy || !hasPicked || hasSelection || isAgain
      ? undefined
      : [ 'drawing', act ];
  if (act === 'paste') return isBusy || isAgain ? undefined : [ 'drawing', act ];
  if (isBusy) return [ 'drawing', 'paintNothing' ];
  if (act === 'pickAll') return [ 'drawing', act ];

  // held down it would make a heap of them
  return [ 'drawing', hasPicked && !isAgain ? act : 'paintNothing' ];
};
const OF_PICKED = [
  'copy',
  'cut',
  'duplicate',
  'paste',
  'pickAll',
] as const satisfies readonly KeyAct[];

/** its own key closes it, though the focus is in its window, and he goes over to the other mode from there too */
const openSettings: Taker = (press, { modes, settings }) => {
  if (!settings?.isOpen || press.isAgain || press.hasCommand || press.hasAlt)
    return undefined;
  if (isKey(press, 'settings')) return [ 'settings', 'toggle' ];

  return modes && press.on !== 'line' && isKey(press, 'otherMode')
    ? [ 'modes', 'goOver' ]
    : undefined;
};

const dialog: Taker = ({ on }) => (on === 'dialog' ? 'its own' : undefined);

/** Esc puts a hint away, which hears of it after us */
const hint: Taker = ({ isUnderHint, key }) =>
  isUnderHint && key === 'Escape' ? 'its own' : undefined;

/** `?` shows the keys and puts them away; Esc is for them, and for nothing under them, a line too */
const shownKeys: Taker = (press, { keys }) => {
  if (!keys) return undefined;
  if (isKey(press, 'back') && keys.isOpen) return [ 'keys', 'close' ];

  return isKey(press, 'keys') &&
    press.on !== 'line' &&
    !press.isAgain &&
    !press.hasCommand
    ? [ 'keys', 'toggle' ]
    : undefined;
};

/** with the focus in the panel's list the arrow keys are its own, on a drawing too */
const rows: Taker = (press, now) => {
  const { hasAlt, hasCommand, hasShift, isInList, on } = press;
  if (!(now.rows && isInList) || on === 'line' || now.drawing?.isHolding)
    return undefined;
  if (hasAlt || hasCommand || hasShift) return undefined;
  const isUp = press.key === keysOf('walkRows')[ 0 ];
  if (isKey(press, 'walkRows')) return [ 'rows', 'walk', isUp ? -1 : 1 ];
  const folds = press.key === keysOf('foldRow')[ 0 ];

  return isKey(press, 'foldRow')
    ? press.isAgain
      ? 'its own'
      : [ 'rows', folds ? 'fold' : 'unfold' ]
    : undefined;
};

/** letters are words there, and every other key is the line's too */
const line: Taker = ({ on }) => (on === 'line' ? 'its own' : undefined);

/** in the panel of the picked part the arrow keys walk, and Enter picks */
const panelOfPart: Taker = (press) => {
  if (press.on !== 'panel') return undefined;
  if (
    isKey(press, 'back') ||
    (isKey(press, 'partPanel') && !press.hasAlt && !press.hasCommand)
  )
    return [ 'drawing', 'leavePanel' ];

  return OWN.has(press.key) ? 'its own' : undefined;
};
/** what the browser does with a row of buttons, whatever our keys are */
const OWN = new Set([
  ' ',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'Backspace',
  'Delete',
  'Enter',
  'Tab',
]);

/** a focused button or link takes Enter as its own press, but for the one that sends the open decision */
const button: Taker = (press, { decisions }) =>
  press.on === 'button' &&
  press.key === 'Enter' &&
  !(decisions?.open && isKey(press, 'send'))
    ? 'its own'
    : undefined;

/** with ⌘ or ⌥ a key is the browser's, but for the one that sends and those that change a drawing */
const command: Taker = (press, now) => {
  const { hasAlt, hasCommand, isAgain } = press;
  const { decisions, comments, drawing: blueprint, pointer, tools } = now;
  // of a closed level ⏎ alone opens it
  if (isKey(press, 'reword') && !hasCommand && blueprint)
    return !isAgain &&
      (blueprint.picked === 'part' || blueprint.picked === 'words') &&
      !blueprint.isAwake &&
      !pointer?.isOn &&
      !tools?.tool
      ? [ 'drawing', 'reword' ]
      : 'its own';
  const changes = now.drawing && changing(press, now);
  if (changes) return changes;
  const sends = isKey(press, 'send') && !hasAlt && !isAgain;
  if (sends && comments?.open === 'asks') return [ 'comments', 'tick', true ];
  if (sends && decisions?.open) return [ 'decisions', 'tick', true ];

  return hasAlt || hasCommand ? 'its own' : undefined;
};

/** he is on an end of the picked arrow: the arrow keys move that, and Tab goes from the one to the other and on */
const arrowEnd: Taker = (press, { drawing: blueprint, modes }) => {
  const { hasAlt, hasCommand, hasShift, isAgain, isInDrawing, on } = press;
  if (!blueprint?.end || on !== 'page' || hasCommand) return undefined;
  const { end, isHolding } = blueprint;
  const isBefore = isKey(press, 'fromArrow');
  if (isBefore || isKey(press, 'toArrow')) {
    // his mouse has one, and there is no way from it; from outside of the drawing it goes through the page
    if (hasAlt || (end === 'none' && (hasShift || isHolding || !isInDrawing)))
      return undefined;
    const next = isBefore ? BEFORE[ end ] : AFTER[ end ];

    return next ? [ 'drawing', 'goToEnd', next ] : 'its own';
  }
  if (end === 'none') return undefined;
  // what he made of it is kept as he leaves
  if (modes && isKey(press, 'otherMode'))
    return hasAlt || isAgain ? 'its own' : [ 'modes', 'goOver' ];
  // the keys that move a part move its end too
  const toMiddle = wayOf(press, 'stretch');
  if (toMiddle) return [ 'drawing', 'moveEnd', 'toMiddle', toMiddle ];
  const along = wayOf(press, 'nudge');
  if (along) return [ 'drawing', 'moveEnd', 'alongOutline', along ];
  const toPart = wayOf(press, 'walk');
  if (toPart)
    return hasShift ? undefined : [ 'drawing', 'moveEnd', 'toPart', toPart ];
  if (isKey(press, 'freeEnd'))
    return isAgain ? 'its own' : [ 'drawing', 'freeEnd' ];
  if (isKey(press, 'remove')) return 'its own';
  if (isKey(press, 'keepEnd'))
    return hasAlt ? undefined : isAgain ? 'its own' : [ 'drawing', 'putEnd' ];

  return isKey(press, 'back') && !isHolding
    ? [ 'drawing', 'goToEnd', 'none' ]
    : undefined;
};
const AFTER = { from: 'to', none: 'from', to: undefined } as const;
const BEFORE = { from: 'none', none: undefined, to: 'from' } as const;

/** a part is in his hand: Esc puts it back, the view goes on moving, and nothing else is to change under it */
const holding: Taker = (press, now) => {
  if (!now.drawing?.isHolding) return undefined;
  if (isKey(press, 'back')) return [ 'drawing', 'putBack' ];
  if (wayOf(press, 'nudge') || wayOf(press, 'stretch'))
    return changing(press, now) ?? 'its own';
  if (press.hasCommand || press.hasAlt) return 'its own';
  const act = drawing(press, now);

  return act && VIEW.has(act[ 1 ] as string) ? act : 'its own';
};
const VIEW = new Set([ 'fit', 'pan', 'zoom' ]);

/** a shape he has not let go of: Esc drops it, and the view goes on moving */
const shape: Taker = (press, now) => {
  if (!now.tools?.isDrawing) return undefined;
  if (isKey(press, 'back')) return [ 'tools', 'dropShape' ];
  if (press.hasCommand || press.hasAlt) return 'its own';
  const act = drawing(press, now);

  return act && VIEW.has(act[ 1 ] as string) ? act : 'its own';
};

/** a tool is on: Enter draws without a mouse, Esc puts it down, the hand too */
const tool: Taker = (press, { tools }) => {
  if (isKey(press, 'back') && (tools?.tool || tools?.isHand))
    return [ 'tools', 'drop' ];
  if (!tools?.tool || !isKey(press, 'place')) return undefined;

  return press.isAgain ? 'its own' : [ 'tools', 'place' ];
};

/** each tool by its letter */
const letters: Taker = (press, { tools }) => {
  if (!tools || press.isAgain || press.hasShift) return undefined;
  if (isKey(press, 'select')) return [ 'tools', 'select' ];
  if (isKey(press, 'hand')) return [ 'tools', 'pick', 'hand' ];
  const tool = TOOLS.find((one) => isKey(press, one));

  return tool && [ 'tools', 'pick', tool ];
};
/** what he draws with */
export const TOOLS = [
  'box',
  'circle',
  'section',
  'arrow',
  'line',
  'text',
] as const satisfies readonly KeyAct[];
export type Tool = (typeof TOOLS)[ number ];
/** or the hand, that moves the view and no part */
export type Mode = Tool | 'hand';
/** both join two parts: a line is an arrow with no head */
export type ArrowTool = Extract<Tool, 'arrow' | 'line'>;
export const isArrowTool = (tool: Tool | undefined): tool is ArrowTool =>
  tool === 'arrow' || tool === 'line';

const changing: Taker = (press, { drawing: blueprint, pointer, tools }) => {
  const isRedo = isKey(press, 'redo');
  if ((isRedo || isKey(press, 'undo')) && !press.hasAlt)
    return press.isAgain ? 'its own' : [ 'drawing', isRedo ? 'redo' : 'undo' ];
  const larger = wayOf(press, 'stretch');
  const way = larger ?? wayOf(press, 'nudge');

  return way &&
    !press.hasCommand &&
    blueprint?.picked &&
    blueprint.picked !== 'covered' &&
    (blueprint.isHolding || !blueprint.isAwake) &&
    !pointer?.isOn &&
    !tools?.tool &&
    // several have no one size
    !(larger && blueprint.picked === 'several')
    ? [ 'drawing', larger ? 'stretch' : 'nudge', way ]
    : undefined;
};

const pointing: Taker = (press, { drawing, pointer }) => {
  if (!pointer?.isOn) return undefined;
  if (isKey(press, 'back')) return [ 'pointer', 'end' ];

  return isKey(press, 'pointAtPicked') &&
    drawing?.picked !== undefined &&
    drawing.picked !== 'several'
    ? [ 'drawing', 'pointAtPicked' ]
    : undefined;
};

/** the comment that is open, its list in sight: with the list away it is not there to be answered */
const comment: Taker = (press, { comments, tools }) => {
  if (press.isAgain || !comments?.open) return undefined;
  if (isKey(press, 'answer'))
    return comments.open === 'asks'
      ? [ 'comments', 'tick', false ]
      : [ 'comments', 'write' ];
  const isDrawing = tools !== undefined;
  if (isKey(press, 'replay', isDrawing)) return [ 'comments', 'replay' ];

  return isKey(press, 'resolve', isDrawing)
    ? [ 'comments', 'resolve' ]
    : undefined;
};

/** a screen that runs while he is beside it */
const awake: Taker = (press, { drawing }) =>
  isKey(press, 'back') && drawing?.isAwake
    ? [ 'drawing', 'letScreenGo' ]
    : undefined;

/** the same in the lens, when the focus is on neither: the screen itself says its own Esc */
const live: Taker = (press, { screens }) =>
  isKey(press, 'back') && screens?.isLive ? [ 'screens', 'letGo' ] : undefined;

/** the line of the open comment goes last: what runs, what points and what is open over the page had their turn */
const tie: Taker = (press, now) =>
  isKey(press, 'back') && now.tie?.isOn ? [ 'tie', 'hide' ] : undefined;

/** what he cut stays where it is */
const cut: Taker = (press, { drawing }) =>
  isKey(press, 'back') && drawing?.hasCut ? [ 'drawing', 'endCut' ] : undefined;

const list: Taker = (press, { decisions, comments, drawing, panel }) => {
  // Esc steps out of what is picked first
  if (isKey(press, 'back') && drawing && drawing.picked === undefined)
    return panel && !panel.isAway ? [ 'panel', 'putAway' ] : undefined;
  const isNext = isKey(press, 'next');
  if (press.isAgain || !(isNext || isKey(press, 'previous'))) return undefined;
  // it steps nowhere unseen: with the panel away its keys show it first
  if (panel?.isAway) return [ 'panel', 'toggle' ];

  if (comments) return [ 'comments', 'step', isNext ? 1 : -1 ];

  return decisions && [ 'decisions', 'step', isNext ? 1 : -1 ];
};

/** the decisions beside the screens, while their list is there */
const decision: Taker = (press, { decisions }) => {
  if (!decisions || press.isAgain) return undefined;
  if (isKey(press, 'settled')) return [ 'decisions', 'toggleSettled' ];
  if (!decisions.open) return undefined;
  if (isKey(press, 'youDecide')) return [ 'decisions', 'pick', 'you decide' ];
  if (isKey(press, 'option'))
    return [ 'decisions', 'pick', keysOf('option').indexOf(press.key) ];

  return isKey(press, 'tick') && decisions.open === 'to tick'
    ? [ 'decisions', 'tick', false ]
    : undefined;
};

const drawing: Taker = (press, now) => {
  if (!now.drawing) return undefined;
  const { hasShift, isAgain, isInDrawing, on } = press;
  if (isKey(press, 'toArrow'))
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
  const far = wayOf(press, 'pan');
  if (far) return [ 'drawing', 'pan', far ];
  const way = wayOf(press, 'walk');
  if (way) return [ 'drawing', 'walk', way ];
  if (isKey(press, 'zoomIn')) return [ 'drawing', 'zoom', true ];
  if (isKey(press, 'zoomOut')) return [ 'drawing', 'zoom', false ];
  if (isKey(press, 'fit')) return [ 'drawing', 'fit' ];
  if (isKey(press, 'partPanel'))
    return now.drawing.hasPanel ? [ 'drawing', 'goToPanel' ] : undefined;
  if (isKey(press, 'closeAll')) return [ 'drawing', 'closeAll' ];
  if (isKey(press, 'closeOne')) return [ 'drawing', 'closeOne' ];
  if (isKey(press, 'remove'))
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
  if (isKey(press, 'back')) return [ 'drawing', 'stepOut' ];

  return isKey(press, 'open') &&
    now.drawing.picked !== undefined &&
    now.drawing.picked !== 'several' &&
    !(isAgain && now.drawing.picked === 'words')
    ? [ 'drawing', ENTER[ now.drawing.picked ] ]
    : undefined;
};
const ENTER = {
  screen:  'wake',
  covered: 'openOver',
  part:    'goIn',
  words:   'reword',
} as const;

const page: Taker = (press, now) => {
  if (press.isAgain) return undefined;
  if (isKey(press, 'comment') && now.pointer) return [ 'pointer', 'toggle' ];
  if (isKey(press, 'settings') && now.settings) return [ 'settings', 'toggle' ];
  if (isKey(press, 'otherMode') && now.modes) return [ 'modes', 'goOver' ];
  if (isKey(press, 'allComments') && now.numbers) return [ 'numbers', 'toggle' ];
  if (isKey(press, 'comments') && now.tabs) return [ 'tabs', 'openComments' ];
  if (isKey(press, 'decisions') && now.tabs?.hasDecisions)
    return [ 'tabs', 'openDecisions' ];

  return isKey(press, 'panel') && now.panel ? [ 'panel', 'toggle' ] : undefined;
};

/** what lies on top comes first */
const TAKERS: readonly Taker[] = [
  ofPicked,
  openSettings,
  dialog,
  hint,
  shownKeys,
  rows,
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
  live,
  tie,
  cut,
  list,
  decision,
  drawing,
  letters,
  page,
];

/** what an arrow key does to an end: another part, a step along the outline, or the next of the five points */
export type EndMove = 'alongOutline' | 'toMiddle' | 'toPart';

type Taker = (press: Press, now: Now) => Act | 'its own' | undefined;

export interface Press extends Pressed {
  /** words on the page are selected */
  hasSelection?: boolean;
  /** the key is held down */
  isAgain:       boolean;
  /** the focus is in the list of the panel */
  isInList?:     boolean;
  /** the drawing itself has the focus, or something in it */
  isInDrawing?:  boolean;
  /** a link's hint is open, with its whole address */
  isUnderHint:   boolean;
  on:            'button' | 'dialog' | 'line' | 'page' | 'panel';
}

/** each part of a page that takes keys: how it stands, which says whether a key is for it, and what it does with one */
export interface KeyParts {
  decisions: {
    does: {
      /** an option by its place, from 0, or the one before the options */
      pick:          (choice: number | 'you decide') => void;
      step:          (direction: -1 | 1) => void;
      tick:          (sendNow: boolean) => void;
      toggleSettled: () => void;
    };
    /** the open one, when it can be answered: `to tick` has something a tick would take */
    is: { open: 'answered' | 'to tick' | undefined };
  };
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
  /** designs and blueprints, in the head */
  modes: {
    does: { goOver: () => void };
    is:   { isThere: true };
  };
  /** the numbers of the comments, on or off */
  numbers: {
    does: { toggle: () => void };
    is:   { isThere: true };
  };
  panel: {
    does: { putAway: () => void; toggle: () => void };
    is:   { isAway: boolean };
  };
  pointer: {
    does: { end: () => void; toggle: () => void };
    is:   { isOn: boolean };
  };
  /** the list of the panel, a row a decision or a comment */
  rows: {
    does: {
      fold:   () => void;
      unfold: () => void;
      walk:   (direction: -1 | 1) => void;
    };
    is: { isThere: true };
  };
  screens: {
    /** the one that runs in the lens */
    does: { letGo: () => void };
    is:   { isLive: boolean };
  };
  /** the gear in the head */
  settings: {
    does: { toggle: () => void };
    is:   { isOpen: boolean };
  };
  /** what the panel can show: a press on a tab, also with the panel away */
  tabs: {
    does: { openComments: () => void; openDecisions: () => void };
    /** a drawing has comments alone */
    is:   { hasDecisions: boolean };
  };
  /** what ties the open comment to its spot in the lens */
  tie: {
    does: { hide: () => void };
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
