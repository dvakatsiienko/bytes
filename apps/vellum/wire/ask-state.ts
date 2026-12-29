import type { Answer, AnswerInput, AskState, AskView } from './messages.ts';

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

/** what the designer knows of an answer, and how far that came */
export interface Told extends Standing {
  as:    'applied' | 'read' | 'sent';
  notes: readonly Note[];
}

/**
 * «ready»: ticked, and in no handover yet; «taken back»: the tick is off an answer the designer has. Both go with the
 * next wake. «changed»: it has one and he says another since, which goes nowhere before its tick. The next three are how
 * far the last handover came.
 */
export type AskStand =
  | 'applied'
  | 'changed'
  | 'read'
  | 'ready'
  | 'sent'
  | 'taken back'
  | 'with him';

interface Note {
  id:   string;
  text: string;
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

  return left.length === 0;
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

export const askStandOf = (
  now: Standing,
  notes: readonly Note[],
  told: Told | undefined,
): AskStand => {
  if (!now.ready) {
    if (!told?.ready) return 'with him';
    const isNothing = now.pick === null && !now.youDecide && notes.length === 0;

    return isNothing || !isNews({ ...now, ready: true }, notes, told)
      ? 'taken back'
      : 'changed';
  }

  return told && !isNews(now, notes, told) ? told.as : 'ready';
};

/** the very answer the designer has; an answer whose round is gone left nothing to come back to */
const isSettled = (
  now: Standing,
  notes: readonly Note[],
  told: Told | undefined,
) =>
  told !== undefined &&
  (told.pick !== null || told.youDecide || told.notes.length > 0) &&
  !isNews(now, notes, told);

/** what a wake takes along; one whose screen lost its pin waits for that */
export const goesWithSend = (stand: AskStand) =>
  stand === 'ready' || stand === 'taken back';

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
} as const satisfies Record<AskStand, AskState>;

export const stateOfStand = (stand: AskStand): AskState => STATE_OF[ stand ];

/** the ask with one press of his that the server did not tell of yet; laid twice it changes nothing more */
export const withAnswer = (
  ask: AskView,
  press: { at: string; body: AnswerInput; id: string } | 'reopen',
  hasFile = true,
): AskView => {
  const before: Answer = ask.answer ?? {
    notes:     [],
    pick:      null,
    picked:    null,
    youDecide: false,
  };
  // its answers are gone, or a question of another round has its name
  if (
    ask.state === 'cleared' ||
    (press !== 'reopen' &&
      press.body.question !== undefined &&
      press.body.question !== ask.question)
  )
    return ask;
  const notes =
    press === 'reopen'
      ? before.notes
      : notesAfter(before, press, ask.told?.notes ?? []);
  // the server took none that it refused
  const inForce = notes.filter(({ isSent }) => isSent !== undefined);
  const now =
    press === 'reopen'
      ? { pick: before.picked, ready: false, youDecide: before.youDecide }
      : afterPress(
          {
            pick:      before.picked,
            ready:     ask.state !== 'open',
            youDecide: before.youDecide,
          },
          {
            choice:   choiceIn(ask, press.body),
            // landed already, its words still took the tick off
            hasWords: notes !== before.notes || press.body.note.trim() !== '',
            isReady:  press.body.isReady,
            notes:    inForce,
          },
          ask.told,
        );
  const stand = askStandOf(now, inForce, ask.told);
  const index = now.pick === null ? -1 : ask.options.indexOf(now.pick);

  return {
    ...ask,
    answer: {
      ...before,
      notes,
      pick:      index === -1 ? null : index,
      picked:    now.pick,
      youDecide: now.youDecide,
    },
    isMoved: isMovedAsk({
      hasFile,
      hasPin:     !ask.isMoved,
      stand,
      wasApplied: ask.applied !== undefined,
    }),
    stand,
    state: stateOfStand(stand),
  };
};

/** the ask once a send took what stands; one with nothing to tell stays as it is */
export const withAskSent = (ask: AskView): AskView => {
  if (!(ask.answer && goesWithSend(ask.stand))) return ask;
  const { answer } = ask;
  const isReady = ask.stand === 'ready';
  const notes = answer.notes.map((note) =>
    note.isSent === undefined ? note : { ...note, isSent: true },
  );
  const said = {
    pick:      answer.picked,
    ready:     isReady,
    youDecide: answer.youDecide,
  };
  const told: Told = {
    ...said,
    as:    'sent',
    notes: notes.filter(({ isSent }) => isSent === true),
  };
  const stand = askStandOf(said, told.notes, told);

  return {
    ...ask,
    answer: {
      ...answer,
      notes,
      sentPick: isReady
        ? answer.picked === null
          ? 'you decide'
          : (answer.pick ?? -1)
        : undefined,
    },
    stand,
    state: stateOfStand(stand),
    told,
  };
};

/** no pin, or no screen: locked. One applied loses its pin on purpose, so it is moved only once it is open again and has no screen */
export const isMovedAsk = (ask: {
  hasFile:    boolean;
  hasPin:     boolean;
  stand:      AskStand;
  wasApplied: boolean;
}) =>
  ask.wasApplied
    ? !ask.hasFile && ask.stand !== 'applied'
    : !(ask.hasFile && ask.hasPin);

const choiceIn = (ask: AskView, { pick }: AnswerInput) => {
  if (pick === null) return undefined;

  return {
    pick:      typeof pick === 'number' ? (ask.options[ pick ] ?? null) : null,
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
