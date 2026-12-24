import { kindOfPicture, kindOfType, MOST_BYTES } from '../../wire/index.ts';
import { createDisk, onWordsDisk } from '@/disk';
import { UnreachableError } from '@/http';

/**
 * The pictures dima added to words that the server does not have yet. Each goes
 * to the browser's own store, on the disk; a line and a press carry its name
 * alone, since localStorage has no room for more. It has the name at once, so
 * nothing he does with the line waits for the disk: whoever needs the bytes does.
 */

/** its name from now on, and `kept`, over once the disk has it; both throw what is wrong with it, in words for him */
export const keepPicture = (file: Blob) => {
  if (file.size > MOST_BYTES)
    throw new Error(
      `it has ${ Math.ceil(file.size / 1024 / 1024) } MB, and 20 MB is the most`,
    );
  const kind = kindOfType(file.type);
  if (!kind) throw new Error(NO_PICTURE);
  const name = `${ crypto.randomUUID() }.${ kind }`;
  takeInHand(name, file);
  // the bytes go to the disk with no look at them before: a reload a moment later still finds them there
  const kept = putDown(name, file).finally(() => onTheWay.delete(name));
  onTheWay.set(name, kept);

  return { kept, name };
};

const putDown = async (name: string, file: Blob) => {
  const [ head, put ] = await Promise.allSettled([
    file.slice(0, 64).arrayBuffer(),
    inStore('readwrite', (store) =>
      store.put({ at: Date.now(), blob: file } satisfies Kept, name),
    ),
  ]);
  const isPicture =
    head.status === 'fulfilled' && kindOfPicture(new Uint8Array(head.value));
  if (isPicture && put.status === 'rejected') {
    // words he saved already still go with it, from here
    onlyHere.add(name);
    sign(name, ONLY_THERE);
    const isFull =
      put.reason instanceof DOMException &&
      put.reason.name === 'QuotaExceededError';
    throw new Error(
      isFull
        ? 'the browser has no room to keep it'
        : 'the browser can’t keep it here',
      { cause: put.reason },
    );
  }
  if (isPicture) return letFall(name);
  const why =
    head.status === 'rejected'
      ? new Error(UNREADABLE, { cause: head.reason })
      : new Error(NO_PICTURE);
  // a send may ask for it at any moment
  wrong.set(name, why);
  letFall(name);
  await inStore('readwrite', (store) => store.delete(name)).catch(() => {});
  throw why;
};

/** what this page was given and the disk does not have yet, or had no room for */
const inHand = new Map<string, Blob>();

/** what the disk refused: the page has it for as long as it is open, and no longer */
const onlyHere = new Set<string>();
export const isOnlyHere = (name: string) => onlyHere.has(name);
/** it goes with this page: the disk refused it, or has not said yet that it has it */
export const isInHand = (name: string) => inHand.has(name);

/** what this page was given and is no picture, or can't be read: words that went meanwhile are told why */
const wrong = new Map<string, Error>();

/** what this page is putting on the disk right now */
const onTheWay = new Map<string, Promise<void>>();

const takeInHand = (name: string, file: Blob) => {
  inHand.set(name, file);
  sign(name, String(Date.now()));
  const { promise, resolve } = Promise.withResolvers<void>();
  letsGo.set(name, resolve);
  navigator.locks.request(lockOf(name), () => promise).catch(() => {});
};
const sign = (name: string, says: string) => {
  try {
    localStorage.setItem(SIGN + name, says);
  } catch {
    // no room: the lock alone tells of it then
  }
};
/** the server has it, or the disk */
export const letFall = (name: string) => {
  inHand.delete(name);
  onlyHere.delete(name);
  try {
    localStorage.removeItem(SIGN + name);
  } catch {
    // blocked: it was never in there
  }
  letsGo.get(name)?.();
  letsGo.delete(name);
};
const letsGo = new Map<string, () => void>();

/**
 * For the other tabs, any of which may send the words: a page has it in hand.
 * The sign stands in localStorage, as the press that names it does, so a tab
 * that sees the press sees the sign; a lock alone came too late for that. The
 * lock is held as long as that page lives, so a sign it left behind says nothing.
 */
const isInOtherHand = async (name: string) => {
  const age = Date.now() - Number(localStorage.getItem(SIGN + name));
  if (age >= 0 && age < LOCKED_MS) return true;
  const { held = [] } = await navigator.locks.query();

  return held.some((lock) => lock.name === lockOf(name));
};
const SIGN = 'picture-in-hand/';
/** the disk refused it, so no other tab waits for it */
const ONLY_THERE = 'only there';
const lockOf = (name: string) => `vellum/picture/${ name }`;
/** by then its page has the lock */
const LOCKED_MS = 2000;

export const NO_PICTURE =
  'it is no png, jpeg, gif, webp or avif picture. Write where the file lies, and an agent can open it there';

const UNREADABLE = 'the browser can’t read it';

/** throws why it can't be had, in words for him; undefined for one that never came, and once the server has it and it was let go here */
export const keptPicture = async (name: string) => {
  const since = performance.now();

  for (;;) {
    const held = inHand.get(name);
    if (held) return held;
    const why = wrong.get(name);
    if (why) throw why;
    // asked first: once no page has it in hand, the disk has it or never will
    const isAwaited = await isInOtherHand(name).catch(() => false);
    const kept = (await inStore('readonly', (store) => store.get(name)).catch(
      (error: unknown) => {
        throw new Error(UNREADABLE, { cause: error });
      },
    )) as Kept | undefined;
    if (kept || !isAwaited) return kept?.blob;
    // that page can't put it down: the turn to send goes to it
    if (
      performance.now() - since > COMING_MS ||
      localStorage.getItem(SIGN + name) === ONLY_THERE
    )
      throw new ElsewhereError('another tab still has a picture of it');
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  }
};
const COMING_MS = 5000;

class ElsewhereError extends UnreachableError {}
export const isElsewhere = (error: unknown) => error instanceof ElsewhereError;

/** the server has them, and the words that name them */
export const letGoOf = (names: readonly string[]) =>
  Promise.all(
    names.map(async (name) => {
      // the server may have it before the disk does
      await onTheWay.get(name)?.catch(() => {});
      letFall(name);

      return inStore('readwrite', (store) => store.delete(name));
    }),
  );

/** what he took out of a line or threw away stays for an undo; a week later it goes, unless a line or a press names it */
export const sweepPictures = async () => {
  for (const key of Object.keys(localStorage))
    if (key.startsWith(SIGN) && !(await isInOtherHand(key.slice(SIGN.length))))
      localStorage.removeItem(key);
  const names = await inStore('readonly', (store) => store.getAllKeys());
  // a line can stand there alone
  const lines = JSON.stringify(
    await onWordsDisk('readonly', (store) => store.getAll()),
  );

  for (const name of names.map(String)) {
    const kept = (await inStore('readonly', (store) => store.get(name))) as
      | Kept
      | undefined;
    const isNamed =
      lines.includes(name) ||
      Object.keys(localStorage).some((key) =>
        localStorage.getItem(key)?.includes(name),
      );
    if (kept && !isNamed && kept.at < Date.now() - WEEK_MS)
      await letGoOf([ name ]);
  }
};
const WEEK_MS = 7 * 24 * 60 * 60_000;

// it outlives the app's name, so the name is not in it
const inStore = createDisk('added-pictures', 'pictures');

interface Kept {
  at:   number;
  blob: Blob;
}
