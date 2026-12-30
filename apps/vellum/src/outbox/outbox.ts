import type {
  AnswerInput,
  AskedWrite,
  BlueprintEdit,
  BlueprintWrite,
  DIMA,
  Landed,
  ReopenInput,
  SendInput,
  Written,
} from '../../wire/index.ts';
import {
  addedPicture,
  decisionKeyOf,
  homeApi,
  homeBefore,
  inOldNames,
  inOurNames,
  kindOfPicture,
  nameInOld,
  nameInOurs,
  partsNamedIn,
  PICTURE_GONE,
  STORE_ID,
} from '../../wire/index.ts';
import {
  homeReads,
  isUnreachable,
  nextStep,
  post,
  put,
  UnreachableError,
} from '@/http';
import { isStopped } from '@/outbox/in-force.ts';
import { placeAfter } from '@/outbox/place.ts';
import { isStep, stepsBehind } from '@/outbox/steps-behind.ts';
import {
  isElsewhere,
  isInHand,
  isOnlyHere,
  keptPicture,
  letFall,
  letGoOf,
  NO_PICTURE,
} from '@/pictures';

/**
 * Every press that writes, kept in the browser from the press until the server
 * has it: a closed page, a dead server or a reload loses none. All tabs share
 * it. One tab at a time sends, always the oldest press first, so an old press
 * never lands on top of a newer one; a press heard twice is told by its id.
 *
 * The page that shows a press owns it: one that left the browser stays laid over what the server said last, till the page
 * has a read it asked for after that. No tab has to say that it sent one, so no tab of any build brings his old pick back.
 */
export const createOutbox = (
  send = sendPress,
  locks = navigator.locks,
  reads = homeReads,
) => {
  let isStarted = false;
  /** no room in the browser, or it is blocked: these live as long as this page does */
  const unkept = new Map<string, Press>();
  /** out of the browser, in the order they left it, and the page has no later read yet */
  let gone: readonly Gone[] = [];
  /** let go of by him or by a refusal, here or in another tab: these never land */
  const dropped = new Set<string>();
  let channel: BroadcastChannel | undefined;
  /** the words are in the browser twice until a press is kept, or done with */
  const settles = new Map<string, () => void>();
  const held = new Map<string, string>();
  const sending = new Set<string>();
  const listeners = new Set<() => void>();

  const read = (): readonly Press[] =>
    [
      // one that grew past the room the browser has is still in there as it was
      ...storedPresses().filter(({ place }) => !unkept.has(place)),
      ...unkept.values(),
    ].toSorted((a, b) => (a.place < b.place ? -1 : 1));
  const look = (): Outbox => {
    const presses = read();

    return {
      gone,
      held: new Map(held),
      isKept:
        unkept.size === 0 &&
        !presses.some((press) => picturesOf(press).some(isInHand)),
      presses,
    };
  };
  let now = look();
  const tell = () => {
    const left = new Set(read().map(({ place }) => place));
    const leaving = now.presses.filter(
      (press) =>
        !left.has(press.place) &&
        !dropped.has(press.place) &&
        !isStopped(press),
    );
    gone = [
      ...gone.filter(({ at, press }) => at > reads.last(press.design)),
      ...leaving.map((press) => ({ at: nextStep(), press })),
    ];

    // nothing is left there that anybody could hold up: another tab sent it, or he threw it away
    for (const design of held.keys()) if (!nextOf(design)) held.delete(design);

    now = look();

    for (const listener of listeners) listener();

    for (const design of new Set(leaving.map((press) => press.design)))
      reads.again(design).catch(() => {});
  };

  const settle = (place: string) => {
    settles.get(place)?.();
    settles.delete(place);
  };
  const keep = (press: Press) => {
    if (dropped.delete(press.place))
      channel?.postMessage({ isBack: true, place: press.place });
    try {
      localStorage.setItem(
        PREFIX + press.place,
        inOldNames(JSON.stringify(press)),
      );
      unkept.delete(press.place);
      settle(press.place);
    } catch {
      unkept.set(press.place, press);
    }
  };
  const forget = ({ place }: Press) => {
    unkept.delete(place);
    settle(place);
    try {
      localStorage.removeItem(PREFIX + place);
    } catch {
      // blocked: it was never in there
    }
  };
  const drop = (press: Press) => {
    dropped.add(press.place);
    channel?.postMessage({ isBack: false, place: press.place });
    forget(press);
  };
  /** the news of a drop and the browser's own come in any order */
  const hearDrop = ({ data }: MessageEvent<Dropped>) => {
    if (data.isBack) dropped.delete(data.place);
    else dropped.add(data.place);
    gone = gone.filter(({ press }) => !dropped.has(press.place));
    tell();
  };

  const nextOf = (design: string) =>
    read().find((press) => press.design === design && !isStopped(press));

  /** a refused press stops the ones behind it that lean on it: they were pressed by somebody who thought it had landed */
  const stop = ({ isEmpty, press, why }: Refusal) => {
    const stopped = [ press ];
    keep({ ...press, refused: why });
    const isOfPicture = lacksPicture({ ...press, refused: why });
    const laterOn = waitingAfter(press, read());
    const steps = isEmpty ? [] : stepsBehind(press, laterOn);

    for (const later of laterOn)
      if (
        steps.includes(later) ||
        stopped.some((one) =>
          // the picture is what failed, and no press on anything else thought of that
          isOfPicture
            ? isSameSubject(later, one) && !isOnlyWords(later)
            : leansOn(later, one),
        )
      ) {
        stopped.push(later);
        keep({ ...later, behind: press.place });
      }
  };

  /** the oldest one, in this tab's turn; false when nobody answered */
  const sendNext = async (design: string) => {
    const press = nextOf(design);
    if (!press) return true;
    try {
      const refused = await send(press);
      held.delete(design);
      if (!refused) noteLanded(press);
      const there = read().find(({ place }) => place === press.place);
      // thrown away while it was on its way
      if (!there) return true;
      if (refused && !press.isQuiet)
        stop({ ...refused, press: { ...refused.press, design: there.design } });
      else if (refused) drop(press);
      else {
        forget(press);
        // a sweep takes what stays behind
        letGoOf(picturesOf(press)).catch(() => {});
      }

      return true;
    } catch (error) {
      if (!isUnreachable(error)) throw error;
      held.set(design, String((error as Error).message));

      return false;
    } finally {
      tell();
    }
  };

  /** a tab that was frozen in its turn must not hold the others for ever */
  const inTurn = async (design: string) => {
    const name = `vellum/outbox/${ nameInOld(design) }`;
    const wait = AbortSignal.timeout(TURN_MS);
    try {
      return await locks.request(name, { signal: wait }, () =>
        sendNext(design),
      );
    } catch (error) {
      if (!wait.aborted) throw error;

      return locks.request(name, { steal: true }, () => sendNext(design));
    }
  };

  const sendAll = async (design: string) => {
    if (sending.has(design)) return;
    sending.add(design);

    while (isStarted && nextOf(design)) {
      // another tab took the turn: this one waits for its next
      const isHeard = await inTurn(design).catch(() => false);
      if (!isHeard)
        await new Promise((resolve) => {
          setTimeout(resolve, RETRY_MS);
        });
    }
    sending.delete(design);
  };
  const wake = () => {
    if (!isStarted) return;

    for (const design of new Set(read().map((press) => press.design)))
      sendAll(design);
  };

  return {
    /** what he pressed: kept first, then sent; `onKept` lets go of the line its words came from */
    add: (press: NewPress, onKept?: () => void) => {
      const at = Date.now();
      const place = placeAfter(read().at(-1)?.place, at, press.id);
      if (onKept) settles.set(place, onKept);
      keep({ ...press, at: new Date(at).toISOString(), place });
      tell();
      wake();
    },
    /** he wants a stopped one all the same, with all that stood behind it; what `how` makes nothing of is let go */
    pressAgain: (
      press: Press,
      how: (one: Press) => Press | undefined = (one) => one,
    ) => {
      for (const one of groupOf(read(), press)) {
        const {
          behind: _behind,
          lost: _lost,
          refused: _refused,
          ...rest
        } = one;
        // one that only waited was never told of anything
        const again = how(isStopped(one) ? withoutSaw(rest) : rest);
        if (again)
          keep(
            one.place === press.place
              ? again
              : notOverLater(again, isStep(again) ? press.place : again.place),
          );
        else drop(one);
      }
      tell();
      wake();
    },
    /** what waits there and was pressed on another drawing than this one goes to a home where nothing sends it */
    setAside: (home: string, storeId: string, why: string) => {
      const others = read().filter(
        (press) =>
          press.design === home &&
          press.storeId !== undefined &&
          press.storeId !== storeId,
      );
      if (others.length === 0) return;

      for (const { behind: _behind, ...press } of others)
        keep({
          ...press,
          design:  homeBefore(home),
          refused: press.refused ?? why,
        });
      tell();
    },
    /** a picture of a press may have found its place, or no room */
    lookAgain: tell,
    read:      () => now,
    /** every page sends what any page left; returns the way to end it */
    start:     () => {
      isStarted = true;
      if ('BroadcastChannel' in globalThis) {
        channel = new BroadcastChannel(DROPS);
        channel.addEventListener('message', hearDrop);
      }
      const handleStorage = ({ key, newValue }: StorageEvent) => {
        if (key !== null && !key.startsWith(PREFIX)) return;
        // another tab is done with it, so what this one holds of it goes too
        if (key !== null && newValue === null) {
          const place = key.slice(PREFIX.length);
          unkept.delete(place);
          settle(place);
        }
        tell();
        wake();
      };
      window.addEventListener('storage', handleStorage);
      tell();
      wake();

      return () => {
        isStarted = false;
        channel?.close();
        channel = undefined;
        window.removeEventListener('storage', handleStorage);
      };
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    /** a stopped one alone: what stood behind it goes on, but for a send, which was to take this one along. Returns the way to have it again */
    throwAwayAlone: (press: Press) => {
      const thrown: Press[] = [];

      for (const one of groupOf(read(), press)) {
        const { behind: _behind, ...rest } = one;
        if (one.place === press.place || one.call === 'send') {
          thrown.push(one);
          drop(one);
        } else keep(notOverLater(rest));
      }
      tell();
      wake();

      return () => {
        for (const one of thrown) keep(one);
        tell();
      };
    },
    /** returns the way to have them again, each where it stood among the others */
    throwAway: (press: Press) => {
      const thrown = goesWith(read(), press);

      for (const one of thrown) drop(one);
      tell();
      wake();

      return () => {
        const isLate = isStopped(notOverLater(press));

        for (const one of thrown)
          if (isStopped(one)) keep(one);
          else if (isLate && one.place !== press.place)
            keep({ ...one, behind: press.place });
          // the edit comes after what was saved since, so a step behind it would go to another one
          else keep(notOverLater(one, press.place));
        tell();
        wake();
      };
    },
  };
};

const PREFIX = 'unsent-press/';
const DROPS = 'vellum/dropped-presses';
const RETRY_MS = 2000;
/** longer than a call waits for its answer; many large pictures may take more, and the same one sent twice is one */
const TURN_MS = 15_000;

/** the newest press that landed on each decision and comment, from any tab: one thrown away must not come back on top of it */
const landedOf = (design: string): Record<string, string> => {
  try {
    const landed: Record<string, string> = {};

    // a tab of the build before may still write under the old name
    for (const key of Object.keys(localStorage))
      if (
        key.startsWith(LANDED) &&
        nameInOurs(key.slice(LANDED.length)) === design
      )
        for (const [ subject, place ] of Object.entries<string>(
          JSON.parse(localStorage.getItem(key) ?? '{}'),
        ))
          if ((landed[ subject ] ?? '') < place) landed[ subject ] = place;

    return landed;
  } catch {
    return {};
  }
};
/** only the tab whose turn it is writes here */
const noteLanded = (press: Press) => {
  const places = landedOf(press.design);

  for (const subject of press.call === 'edit'
    ? [ ...subjectsOf(press), ANY_EDIT ]
    : subjectsOf(press))
    if ((places[ subject ] ?? '') < press.place) places[ subject ] = press.place;

  try {
    localStorage.setItem(
      LANDED + nameInOld(press.design),
      JSON.stringify(places),
    );
  } catch {
    // full or blocked: an undo is then as sure as the browser lets it be
  }
};
const LANDED = 'landed-press/';

/** no part has such an id */
const ANY_EDIT = 'any edit';

/** one that stood still while a later one on the same thing landed: it asks him first, or old words lie over new ones */
const notOverLater = (press: Press, since = press.place): Press =>
  // a step would go to the later edit, whatever that was about
  (isStep(press) ? [ ANY_EDIT ] : subjectsOf(press)).some(
    (subject) => (landedOf(press.design)[ subject ] ?? '') > since,
  )
    ? { ...press, refused: 'what you pressed there later is saved already' }
    : press;

const storedPresses = () => {
  try {
    return Object.keys(localStorage).flatMap((key) =>
      key.startsWith(PREFIX) ? parsed(localStorage.getItem(key)) : [],
    );
  } catch {
    return [];
  }
};

const parsed = (text: string | null): Press[] => {
  try {
    const press: unknown = JSON.parse(inOurNames(text ?? ''));

    return typeof press === 'object' && press !== null && 'place' in press
      ? [ press as Press ]
      : [];
  } catch {
    return [];
  }
};

/** before the words that name them; one that is not here any more is on the server, or the words are refused there. Tells which can't get there, and why */
const sendPictures = async (press: Press) => {
  const lost: string[] = [];
  const whys = new Set<string>();
  let elsewhere: unknown;

  for (const name of picturesOf(press)) {
    try {
      const picture = await readPicture(name);
      if (picture)
        await put(addedPicture(press.design, name), picture, meantFor(press));
      // the tab that has the other one needs no more of this page
      if (isOnlyHere(name)) letFall(name);
    } catch (error) {
      if (isElsewhere(error)) {
        elsewhere = error;
        continue;
      }
      if (isUnreachable(error)) throw error;
      lost.push(name);
      whys.add((error as Error).message);
    }
  }

  if (elsewhere) throw elsewhere;

  return lost.length > 0
    ? { lost, why: `a picture in it can’t go along: ${ [ ...whys ].join(', ') }` }
    : undefined;
};

/** whole, before the server hears of it: a file that can't be read to its end would look like a server that is gone */
const readPicture = async (name: string) => {
  const picture = await keptPicture(name);
  if (!picture) return undefined;
  const bytes = await picture.arrayBuffer().catch((error: unknown) => {
    throw new Error('the browser can’t read it', { cause: error });
  });
  const kind = kindOfPicture(new Uint8Array(bytes));
  if (!kind) throw new Error(NO_PICTURE);

  return new Blob([ bytes ], { type: `image/${ kind }` });
};

/** it was refused for a picture in it alone, and its words can go without that one */
export const lacksPicture = ({ lost, refused }: Press) =>
  lost !== undefined || refused === PICTURE_GONE;

export const picturesOf = (press: Press) =>
  press.call === 'comments'
    ? press.body.writes.flatMap((write) =>
        'pictures' in write ? (write.pictures ?? []) : [],
      )
    : [];

/** the server refuses it once another drawing has the name */
const meantFor = ({ storeId }: Press): Record<string, string> =>
  storeId === undefined ? {} : { [ STORE_ID ]: storeId };

/** tells what of it was refused, and why; throws only when nobody answered */
const sendPress = async (press: Press): Promise<Refusal | undefined> => {
  try {
    const missing = await sendPictures(press);
    if (missing)
      return { press: { ...press, lost: missing.lost }, why: missing.why };
    const answer = await post(homeApi(press.design, press.call), press.body, {
      headers: meantFor(press),
    });
    if (press.call === 'edit') {
      const landed = answer as Landed;
      // a death came between, and the same edit sent again is told once the file can be read
      if (landed.is === 'unknown') throw new UnreachableError(landed.why);

      return landed.is === 'refused' ? { ...landed, press } : undefined;
    }
    if (press.call !== 'comments') return undefined;
    const whys = new Map(
      (answer as Written[]).flatMap((one) =>
        'why' in one ? [[ one.id, one.why ]] : [],
      ),
    );
    if (whys.size === 0) return undefined;
    // the others of the same press landed
    const writes = press.body.writes.filter(({ id }) => whys.has(id));

    return {
      press: { ...press, body: { ...press.body, writes } },
      why:   [ ...new Set(whys.values()) ].join(', '),
    };
  } catch (error) {
    if (isUnreachable(error)) throw error;

    return {
      press,
      why: error instanceof Error ? error.message : String(error),
    };
  }
};

/** what he pressed in the same place after this one, and goes out still */
const waitingAfter = ({ design, place }: Press, presses: readonly Press[]) =>
  presses.filter(
    (later) =>
      later.place > place && later.design === design && !isStopped(later),
  );

/** a stopped press and the ones that wait behind it */
export const groupOf = (presses: readonly Press[], { place }: Press) =>
  presses.filter((one) => one.place === place || one.behind === place);

/** a press he throws away, and all that goes with it */
export const goesWith = (presses: readonly Press[], press: Press) => [
  ...groupOf(presses, press),
  ...(isStopped(press) ? [] : stepsBehind(press, waitingAfter(press, presses))),
];

/** about the same decision or comment, or a press that wakes: a send, and a tick that does; plain words lean on nothing, and on an edit of a drawing its own steps back alone */
const leansOn = (later: Press, before: Press) =>
  before.call !== 'edit' &&
  (later.call === 'send' ||
    (later.call === 'answer' && later.body.sendNow === true) ||
    (!isOnlyWords(later) && isSameSubject(later, before)));

/** both are about one decision or one comment */
export const isSameSubject = (one: Press, other: Press) =>
  subjectsOf(one).some((subject) => subjectsOf(other).includes(subject));

export const isOnlyWords = (press: Press) =>
  press.call === 'answer'
    ? press.body.pick === null && press.body.isReady === undefined
    : press.call === 'comments' &&
      press.body.writes.every(
        (write) => write.kind === 'reply' && write.mark === undefined,
      );

const subjectsOf = (press: Press): readonly (number | string)[] => {
  switch (press.call) {
    case 'answer':
    case 'reopen':
      return [ decisionKeyOf(press.body.id) ];
    case 'comments':
      return press.body.writes.flatMap((write) =>
        'comment' in write ? [ write.comment ] : [],
      );
    case 'edit':
      return partsNamedIn(press.body);
    case 'send':
      return [];
    default:
      press satisfies never;

      // of a newer page's kind, in a page that stayed open
      return [];
  }
};

/** he was told what changed, so the press no longer asks about it; a tick is a yes to what he read then, and to nothing later */
const withoutSaw = (press: Press): Press => {
  switch (press.call) {
    case 'answer':
      return { ...press, body: { ...press.body, sawApplied: undefined } };
    case 'reopen':
      return { ...press, body: { ...press.body, sawApplied: undefined } };
    case 'comments': {
      const writes = press.body.writes.map((write) =>
        'saw' in write && !('mark' in write && write.mark)
          ? { ...write, saw: undefined }
          : write,
      );

      return { ...press, body: { ...press.body, writes } };
    }
    case 'edit':
    case 'send':
      return press;
    default:
      return press satisfies never;
  }
};

type Call =
  | { body: AnswerInput; call: 'answer' }
  | {
      body: { by: 'dima'; writes: (AskedWrite | BlueprintWrite)[] };
      call: 'comments';
    }
  | { body: HisEdit; call: 'edit' }
  | { body: ReopenInput; call: 'reopen' }
  | { body: SendInput; call: 'send' };

/** he goes over what he sees, so it says no mark */
type HisEdit = BlueprintEdit & { by: typeof DIMA };

export type NewPress = Call & {
  /** where the decision of an answer stands, so its note can still land there with the question gone */
  screen?:  string;
  id:       string;
  /** nothing he pressed himself, so it is neither counted nor asked about */
  isQuiet?: true;
  /** the design, or the home of a blueprint */
  design:   string;
  /** what he pressed, in words */
  says:     string;
  /** the drawing he pressed it on, whatever has its name later */
  storeId?: string | undefined;
  /** his own words in it */
  text?:    string | undefined;
};

export type Press = NewPress & {
  at:       string;
  /** it waits for a refused one, by its place */
  behind?:  string;
  /** the pictures it was refused for, by name */
  lost?:    readonly string[];
  /** where it stands among all presses of all tabs */
  place:    string;
  refused?: string;
};

/** what one tab tells the others of a press it let go of, or has again */
interface Dropped {
  isBack: boolean;
  place:  string;
}

/** a press that left the browser, and the page's step it left at */
interface Gone {
  at:    number;
  press: Press;
}

interface Refusal {
  /** a step that meant no edit, so none behind it did */
  isEmpty?: true | undefined;
  press:    Press;
  why:      string;
}

export interface Outbox {
  gone:    readonly Gone[];
  /** why nothing goes out, by design */
  held:    ReadonlyMap<string, string>;
  /** a closed page loses none of them */
  isKept:  boolean;
  presses: readonly Press[];
}
