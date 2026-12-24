import { kindOfPicture, kindOfType, MOST_BYTES } from '../../wire/index.ts';
import { createDisk, onWordsDisk } from '@/disk';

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
  inHand.set(name, file);

  // the bytes go to the disk with no look at them before: a reload a moment later still finds them there
  return {
    kept: navigator.locks.request(lockOf(name), () => putDown(name, file)),
    name,
  };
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
    // it stays in the hand of this page: words he saved already still go with it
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
  if (isPicture) {
    inHand.delete(name);

    return;
  }
  const why =
    head.status === 'rejected'
      ? new Error(UNREADABLE, { cause: head.reason })
      : new Error(NO_PICTURE);
  // a send may ask for it at any moment
  wrong.set(name, why);
  inHand.delete(name);
  await inStore('readwrite', (store) => store.delete(name)).catch(() => {});
  throw why;
};

/** what this page was given and the disk does not have yet, or had no room for */
const inHand = new Map<string, Blob>();

/** what this page was given and is no picture, or can't be read: words that went meanwhile are told why */
const wrong = new Map<string, Error>();

/** held while the disk takes it, so another tab knows that it is coming */
const lockOf = (name: string) => `vellum/picture/${ name }`;

export const NO_PICTURE =
  'it is no png, jpeg, gif, webp or avif picture. Write where the file lies, and an agent can open it there';

const UNREADABLE = 'the browser can’t read it';

/** throws why it can't be had, in words for him; undefined for one that never came, and once the server has it and it was let go here */
export const keptPicture = async (name: string) => {
  const held = inHand.get(name);
  if (held) return held;
  const why = wrong.get(name);
  if (why) throw why;
  const wait = AbortSignal.timeout(COMING_MS);
  const look = async () =>
    (
      (await inStore('readonly', (store) => store.get(name))) as
        | Kept
        | undefined
    )?.blob;
  try {
    return await navigator.locks.request(lockOf(name), { signal: wait }, look);
  } catch (error) {
    // a tab that was frozen holds it for ever, and the disk may have it all the same
    if (wait.aborted) return look();
    throw new Error(UNREADABLE, { cause: error });
  }
};
const COMING_MS = 10_000;

/** the server has them, and the words that name them */
export const letGoOf = (names: readonly string[]) =>
  Promise.all(
    names.map((name) =>
      // the server may have it before the disk does
      navigator.locks.request(lockOf(name), () => {
        inHand.delete(name);

        return inStore('readwrite', (store) => store.delete(name));
      }),
    ),
  );

/** what he took out of a line or threw away stays for an undo; a week later it goes, unless a line or a press names it */
export const sweepPictures = async () => {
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
