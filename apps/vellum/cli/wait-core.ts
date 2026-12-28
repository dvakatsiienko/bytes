import { inParts } from './in-parts.ts';
import { oneAtATime } from './one-at-a-time.ts';

/**
 * A `wait`, for a design and a blueprint alike: what is new is printed, then said to
 * be printed, and what fails is tried again. No word is lost: what was not
 * printed is not marked, and what could not be marked is marked later. None is
 * printed twice by one `wait`; a design's log also tells which print another
 * `wait` began, so a repeat of it says so there.
 */
export const waitOn = async (
  source: WaitSource,
  hands: Hands,
): Promise<never> => {
  const look = lookerOf(source, hands);
  source.watch?.(look);
  look();
  let said = '';

  // a held-open process: Monitor ends it. A server that went away is started again: his page needs one to send to
  for (;;) {
    try {
      await source.follow(look);
      said = '';
    } catch (error) {
      const message = messageOf(error);
      if (message !== said) hands.warn(message);
      said = message;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, HOLD_MS);
    });
  }
};

/** looks once more, soon, however often it is called; a look that failed looks again by itself */
export const lookerOf = (source: WaitSource, hands: Hands) => {
  const check = checkOf(source, hands);
  let retry: ReturnType<typeof setTimeout> | undefined;
  let fails = 0;
  let said = '';
  // two changes close together would both see the new one before either marks it, and print it twice
  const look = oneAtATime(async () => {
    clearTimeout(retry);
    try {
      await check();
      said = '';
      fails = 0;
    } catch (error) {
      // a half-written file retries; a bug in this script never hides behind the retry
      if (error instanceof ReferenceError || error instanceof TypeError) {
        hands.stop(error.message);

        return;
      }
      const message = messageOf(error);
      if (message !== said) hands.warn(`trying again — ${ message }`);
      said = message;
      // what is refused for good, a drawing that is gone, is asked for less and less
      retry = setTimeout(
        look,
        Math.min(hands.retryMs * 2 ** fails, LONGEST_MS),
      );
      fails += 1;
    }
  });

  return () => {
    look();
  };
};

const checkOf = (source: WaitSource, hands: Hands) => {
  const printed = new Set<string>();
  /** printed, and nobody was told so yet */
  const unmarked = new Set<string>();

  /** false when nothing was new */
  const printNext = async () => {
    const { again, blocks, head = [], known = [] } = await source.read(printed);

    for (const id of known) printed.add(id);
    const fresh = blocks.flatMap((block) => block.fresh);

    // only for the word «repeat», so a server that has no such call stops nothing
    for (const id of fresh) await source.begin?.(id).catch(() => {});
    const items = [
      ...head,
      ...blocks.flatMap((block) =>
        block.items.length > 0
          ? [ ...labelOf(block, hands), ...block.items ]
          : [],
      ),
    ];
    if (items.length > 0) await hands.say(inParts(items, again));

    for (const block of blocks)
      for (const id of [ ...block.fresh, ...(block.shared ?? []) ])
        printed.add(id);

    for (const id of fresh) unmarked.add(id);

    return fresh.length > 0;
  };
  /** one that fails is tried again with the next look, and holds up no other */
  const mark = async () => {
    const failures: unknown[] = [];

    for (const id of unmarked)
      try {
        await source.mark(id);
        unmarked.delete(id);
      } catch (error) {
        failures.push(error);
      }

    return failures;
  };

  return async () => {
    let isMore = true;
    let failures: unknown[] = [];

    // a source may give one send at a time: each is marked before the next is printed
    while (isMore) {
      isMore = await printNext();
      failures = await mark();
    }
    if (failures.length > 0) throw failures[ 0 ];
  };
};

/** a wait that is gone began to print it, and never said that it was out */
const labelOf = ({ begun = [], label }: Block, { isRunning }: Hands) => {
  if (label !== undefined) return [ label ];

  return begun.some((one) => !isRunning(one))
    ? [ 'this may be a repeat: a wait was stopped while it printed it' ]
    : [];
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** how soon a server that went away is looked for again */
const HOLD_MS = 2000;
const LONGEST_MS = 5000;

/** where the words come from: a design by its files, a blueprint by its server */
export interface WaitSource {
  /** before a print: this one began */
  begin?: (id: string) => Promise<unknown>;
  /** holds on to the server until it lets go */
  follow: (look: () => void) => Promise<void>;
  /** after a print: this one is out */
  mark:   (id: string) => Promise<unknown>;
  /** what is new, all of it or the oldest alone: it is asked again until nothing is */
  read:   (printed: ReadonlySet<string>) => Promise<News>;
  /** hears of a change by itself, with no word of the server */
  watch?: (look: () => void) => void;
}

interface News {
  /** the call that prints all of it once more, for a print too long */
  again?: string | undefined;
  blocks: readonly Block[];
  /** what stands before the blocks */
  head?:  readonly string[];
  /** what needs no print, now or later */
  known?: readonly string[];
}

export interface Block {
  /** the waits that began to print it */
  begun?:  readonly Printer[] | undefined;
  /** what this wait prints first, and marks */
  fresh:   readonly string[];
  items:   readonly string[];
  label?:  string | undefined;
  /** what another one marks */
  shared?: readonly string[];
}

/** a wait, by its process and when it said a word */
interface Printer {
  at:  string;
  pid: number;
}

export interface Hands {
  /** this one too: what it began itself is no repeat */
  isRunning: (printer: Printer) => boolean;
  retryMs:   number;
  /** resolves once the words are out */
  say:       (parts: readonly string[]) => Promise<void>;
  /** for good: a bug of ours */
  stop:      (why: string) => void;
  warn:      (words: string) => void;
}
