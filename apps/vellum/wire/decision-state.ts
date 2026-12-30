import type {
  Answer,
  AnswerInput,
  DecisionState,
  DecisionView,
} from './messages.ts';

/**
 * Where an answer stands, as plain functions: what he said now, held against
 * what the designer was told. The server asks with what its log says, and the
 * page with a press that is still on its way laid over it, so both say the same.
 */

/** what he says to a question at one moment */
export interface Standing {
  pick:      string | null;
  ready:     boolean;
  youDecide: boolean;
}

/** what the designer was given of an answer, and how far that came; «ready»: it lies there for whoever looks, and no handover took it yet */
export interface Told extends Standing {
  as:            'applied' | 'read' | 'ready' | 'sent';
  notes:         readonly Note[];
  /** ticked after he took back the answer the designer has, and that was not told either */
  wasTakenBack?: boolean;
}

/** where an answer stands, with what the designer has */
export interface Held {
  /** what a handover took, the last of it */
  heard?: Told | undefined;
  stand:  DecisionStand;
  /** what the designer reads at its next look: the last tick, or the last tick taken off */
  told?:  Told | undefined;
}

/**
 * «ready»: ticked, and in no handover yet; «taken back»: the tick is off an answer the designer has. Both go with the
 * next wake. «changed»: he ticked one and says another since, which goes nowhere before its tick; the ticked one goes.
 * The next three are how far the last handover came.
 */
export type DecisionStand =
  | 'applied'
  | 'changed'
  | 'read'
  | 'ready'
  | 'sent'
  | 'taken back'
  | 'with him';

interface Note {
  id:      string;
  /** the designer has not read it, so nobody has to tell that he took it away */
  isRead?: boolean;
  text:    string;
}

export const NOTHING_SAID: Standing = {
  pick:      null,
  ready:     false,
  youDecide: false,
};

const isSameStanding = (a: Standing, b: Standing) =>
  a.ready === b.ready && isSameChoice(a, b);

const isSameChoice = (a: Omit<Standing, 'ready'>, b: Omit<Standing, 'ready'>) =>
  a.pick === b.pick && a.youDecide === b.youDecide;

/** the same words in force: a note said again letter by letter is the one it stands for */
const isSameNotes = (now: readonly Note[], told: readonly Note[]) => {
  const left = [ ...told ];

  for (const note of now) {
    const at = left.findIndex(
      ({ id, text }) => id === note.id || text === note.text,
    );
    if (at === -1) return false;
    left.splice(at, 1);
  }

  return left.every(({ isRead }) => isRead === false);
};

/** something the designer has not heard, ticked or not; what ends where it was is nothing new */
export const isNews = (
  now: Standing,
  notes: readonly Note[],
  told: Told | undefined,
) =>
  !(
    isSameStanding(now, told ?? NOTHING_SAID) &&
    isSameNotes(notes, told?.notes ?? [])
  );

/** one more word of his: what it makes of where the answer stood. The server lays its log's lines so, and the page a press on its way */
export const heldAfter = (
  before: Held,
  now: Standing,
  notes: readonly Note[],
  isTakenBack: boolean,
): Held => {
  const { heard, stand, told } = before;
  if (!now.ready && isEmptied(heard, notes)) {
    const isTicked = told?.as === 'ready' && told.ready;

    return heldAfter(
      isTicked
        ? { stand, told: { ...told, wasTakenBack: false } }
        : { stand: 'with him' },
      now,
      notes,
      isTakenBack,
    );
  }
  const wasTakenBack = stand === 'taken back' || told?.wasTakenBack === true;
  if (now.ready)
    return heard && !isNews(now, notes, heard)
      ? { heard, stand: heard.as, told: heard }
      : {
          heard,
          stand: 'ready',
          told:  { ...now, as: 'ready', notes, wasTakenBack },
        };
  if (isTakenBack || !isSomething(now, notes)) {
    if (!heard?.ready) return { heard, stand: 'with him' };

    // the tick nobody was told of is gone, and the designer keeps the answer before it
    return stand === 'ready' && !wasTakenBack && isSomething(now, notes)
      ? { heard, stand: 'changed', told: heard }
      : { heard, stand: 'taken back', told: { ...now, as: 'ready', notes } };
  }

  // with the tick off, what he says next waits for a tick of its own
  return stand === 'taken back' || stand === 'with him'
    ? before
    : withoutGone({ ...before, stand: 'changed' }, notes);
};

/** it was notes alone, and he took them away before the designer read one: there is nothing it knows of */
const isEmptied = (heard: Told | undefined, notes: readonly Note[]) =>
  heard?.ready === true &&
  !isSomething(heard, []) &&
  heard.notes.length > 0 &&
  heard.notes.every(
    ({ id, isRead }) =>
      isRead === false && !notes.some((note) => note.id === id),
  );

/** a note he took away goes with no tick from before, unless the designer read it; a tick with nothing left in it is none */
const withoutGone = (held: Held, notes: readonly Note[]): Held => {
  const { heard, told } = held;
  if (told?.as !== 'ready') return held;
  const isThere = ({ id }: Note) =>
    notes.some((note) => note.id === id) ||
    heard?.notes.some((note) => note.id === id && note.isRead === true);
  const left = { ...told, notes: told.notes.filter(isThere) };
  if (left.notes.length === told.notes.length) return held;
  if (isSomething(left, left.notes) && isNews(left, left.notes, heard))
    return { ...held, told: left };
  if (!heard?.ready) return { heard, stand: 'with him' };

  return isSomething(left, left.notes) || !told.wasTakenBack
    ? { heard, stand: 'changed', told: heard }
    : {
        heard,
        stand: 'taken back',
        told:  { ...NOTHING_SAID, as: 'ready', notes: [] },
      };
};

/** before he says anything new: as the last handover left it */
export const heldFrom = (heard: Told | undefined): Held =>
  heard?.ready
    ? { heard, stand: heard.as, told: heard }
    : { heard, stand: 'with him' };

export const isSomething = (
  { pick, youDecide }: Pick<Standing, 'pick' | 'youDecide'>,
  notes: readonly Note[],
) => pick !== null || youDecide || notes.length > 0;

/** the answer his pick can bring back: with the tick off, still the one the designer has */
export const backTo = ({ heard, told }: Held) => (told?.ready ? told : heard);

/** the very answer the designer has; an answer whose round is gone left nothing to come back to */
const isSettled = (
  now: Standing,
  notes: readonly Note[],
  told: Told | undefined,
) => told !== undefined && isSomething(now, notes) && !isNews(now, notes, told);

/** what a wake takes along; one whose screen lost its pin waits for that */
export const goesWithSend = ({ stand, told }: Held) =>
  stand === 'ready' ||
  stand === 'taken back' ||
  (stand === 'changed' && told?.as === 'ready');

/** what a press makes of the answer: any change takes the tick off, unless the press is a tick itself or brings back what the designer has */
export const afterPress = (
  now: Standing,
  said: {
    choice:   Omit<Standing, 'ready'> | undefined;
    hasWords: boolean;
    isReady:  boolean | undefined;
    /** the words in force with this press in */
    notes:    readonly Note[];
  },
  told: Told | undefined,
) => {
  const choice = said.choice ?? now;
  // his own words light «you decide» by themselves: pressed again beside them, it is that answer and no new one
  const isOwn =
    choice.youDecide &&
    told?.youDecide === false &&
    told.pick === null &&
    isSettled({ ...told, ready: true }, said.notes, told);
  const { pick, youDecide } = isOwn ? told : choice;
  const isChanged = said.hasWords || !isSameChoice({ pick, youDecide }, now);

  return {
    isChanged,
    pick,
    ready:
      said.isReady ??
      ((now.ready && !isChanged) ||
        isSettled({ pick, ready: true, youDecide }, said.notes, told)),
    youDecide,
  };
};

const STATE_OF = {
  applied:      'applied',
  changed:      'open',
  read:         'read',
  ready:        'answered',
  sent:         'answered',
  'taken back': 'open',
  'with him':   'open',
} as const satisfies Record<DecisionStand, DecisionState>;

export const stateOfStand = (stand: DecisionStand): DecisionState =>
  STATE_OF[ stand ];

/** the decision with one press of his that the server did not tell of yet; laid twice it changes nothing more */
export const withAnswer = (
  decision: DecisionView,
  press: { at: string; body: AnswerInput; id: string } | 'reopen',
  hasFile = true,
): DecisionView => {
  const before: Answer = decision.answer ?? {
    notes:     [],
    pick:      null,
    picked:    null,
    youDecide: false,
  };
  // its answers are gone, or a question of another round has its name
  if (
    decision.state === 'cleared' ||
    (press !== 'reopen' &&
      press.body.question !== undefined &&
      press.body.question !== decision.question)
  )
    return decision;
  const notes =
    press === 'reopen'
      ? before.notes
      : notesAfter(before, press, decision.heard?.notes ?? []);
  // the server took none that it refused
  const inForce = notes.filter(({ isSent }) => isSent !== undefined);
  const { isChanged, ...now } =
    press === 'reopen'
      ? {
          isChanged: false,
          pick:      before.picked,
          ready:     false,
          youDecide: before.youDecide,
        }
      : afterPress(
          {
            pick:      before.picked,
            ready:     decision.state !== 'open',
            youDecide: before.youDecide,
          },
          {
            choice:   choiceIn(decision, press.body),
            // landed already, its words still took the tick off
            hasWords: notes !== before.notes || press.body.note.trim() !== '',
            isReady:  press.body.isReady,
            notes:    inForce,
          },
          backTo(decision),
        );
  const held = heldAfter(
    decision,
    now,
    inForce,
    press === 'reopen' || (decision.state !== 'open' && !isChanged),
  );
  const index = now.pick === null ? -1 : decision.options.indexOf(now.pick);

  return {
    ...decision,
    answer: {
      ...before,
      notes,
      pick:      index === -1 ? null : index,
      picked:    now.pick,
      youDecide: now.youDecide,
    },
    heard:   held.heard,
    isMoved: isMovedDecision({
      hasFile,
      hasPin:     !decision.isMoved,
      stand:      held.stand,
      wasApplied: decision.applied !== undefined,
    }),
    stand: held.stand,
    state: stateOfStand(held.stand),
    told:  held.told,
  };
};

/** the decision once a send took what stands; one with nothing to tell stays as it is, and so does what he says over a tick */
export const withDecisionSent = (decision: DecisionView): DecisionView => {
  if (!(decision.answer && decision.told && goesWithSend(decision)))
    return decision;
  const took = new Set(decision.told.notes.map(({ id }) => id));
  const heard: Told = {
    ...decision.told,
    as:    'sent',
    notes: decision.told.notes.map((note) => ({ isRead: false, ...note })),
  };
  const held =
    decision.stand === 'changed'
      ? { ...decision, heard, told: heard }
      : { told: undefined, ...heldFrom(heard) };

  return {
    ...decision,
    answer: {
      ...decision.answer,
      notes: decision.answer.notes.map((note) =>
        took.has(note.id) ? { ...note, isSent: true } : note,
      ),
    },
    heard,
    stand: held.stand,
    state: stateOfStand(held.stand),
    told:  held.told,
  };
};

/** no pin, or no screen: locked. One applied loses its pin on purpose, so it is moved only once it is open again and has no screen */
export const isMovedDecision = (decision: {
  hasFile:    boolean;
  hasPin:     boolean;
  stand:      DecisionStand;
  wasApplied: boolean;
}) =>
  decision.wasApplied
    ? !decision.hasFile && decision.stand !== 'applied'
    : !(decision.hasFile && decision.hasPin);

const choiceIn = (decision: DecisionView, { pick }: AnswerInput) => {
  if (pick === null) return undefined;

  return {
    pick:      typeof pick === 'number' ? (decision.options[ pick ] ?? null) : null,
    youDecide: pick === 'you decide',
  };
};

/** the new words stand where the ones they change stood */
const notesAfter = (
  { notes }: Answer,
  { at, body, id }: { at: string; body: AnswerInput; id: string },
  told: readonly Note[],
) => {
  const { note, over = [] } = body;
  const text = note.trim();
  const isOver = (one: Answer[ 'notes' ][ number ]) => over.includes(one.id);
  // landed, and an earlier press laid again brought back what it stands for
  if (notes.some((one) => one.id === id))
    return notes.some(isOver) ? notes.filter((one) => !isOver(one)) : notes;
  if (text === '' && !notes.some(isOver)) return notes;
  const place = notes.findIndex(isOver);
  // said again letter by letter, it is the one the designer has
  const isSent = told.some((one) => one.text === text);
  const said = text === '' ? [] : [{ at, id, isSent, text }];
  if (place === -1) return [ ...notes, ...said ];

  return [
    ...notes.slice(0, place),
    ...said,
    ...notes.slice(place).filter((one) => !isOver(one)),
  ];
};
