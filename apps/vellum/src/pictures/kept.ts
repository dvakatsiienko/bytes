import { kindOfPicture, MOST_BYTES } from '../../wire/index.ts';

/**
 * The pictures dima added to words that the server does not have yet. Each is
 * in the browser's own store, on the disk, before a line shows it; a line and a
 * press carry its name alone, since localStorage has no room for more.
 */

/** the name it has from now on; throws what is wrong with it, in words for him */
export const keepPicture = async (file: Blob) => {
  if (file.size > MOST_BYTES)
    throw new Error(
      `it has ${ Math.ceil(file.size / 1024 / 1024) } MB, and 20 MB is the most`,
    );
  const bytes = await file.arrayBuffer().catch((error: unknown) => {
    throw new Error('the browser can’t read it', { cause: error });
  });
  const kind = kindOfPicture(new Uint8Array(bytes));
  if (!kind)
    throw new Error(
      'it is no png, jpeg, gif, webp or avif picture. Write where the file lies, and an agent can open it there',
    );
  const name = `${ crypto.randomUUID() }.${ kind }`;
  const blob = new Blob([ bytes ], { type: `image/${ kind }` });
  await inStore('readwrite', (store) =>
    store.put({ at: Date.now(), blob } satisfies Kept, name),
  ).catch((error: unknown) => {
    const isFull =
      error instanceof DOMException && error.name === 'QuotaExceededError';
    throw new Error(
      isFull
        ? 'the browser has no room to keep it'
        : 'the browser can’t keep it here',
      { cause: error },
    );
  });

  return name;
};

/** undefined once the server has it and it was let go here */
export const keptPicture = async (name: string) =>
  ((await inStore('readonly', (store) => store.get(name))) as Kept | undefined)
    ?.blob;

/** the server has them, and the words that name them */
export const letGoOf = (names: readonly string[]) =>
  Promise.all(
    names.map((name) => inStore('readwrite', (store) => store.delete(name))),
  );

/** what he took out of a line or threw away stays for an undo; a week later it goes, unless a line or a press names it */
export const sweepPictures = async () => {
  const names = await inStore('readonly', (store) => store.getAllKeys());

  for (const name of names.map(String)) {
    const kept = (await inStore('readonly', (store) => store.get(name))) as
      | Kept
      | undefined;
    const isNamed = Object.keys(localStorage).some((key) =>
      localStorage.getItem(key)?.includes(name),
    );
    if (kept && !isNamed && kept.at < Date.now() - WEEK_MS)
      await letGoOf([ name ]);
  }
};
const WEEK_MS = 7 * 24 * 60 * 60_000;

/** one call on the store, over once it is on the disk */
const inStore = async <T>(
  mode: IDBTransactionMode,
  ask: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await opened();
  try {
    return await new Promise((resolve, reject) => {
      const change = db.transaction(STORE, mode, { durability: 'strict' });
      const request = ask(change.objectStore(STORE));
      change.addEventListener('complete', () => resolve(request.result));
      change.addEventListener('abort', () => reject(change.error));
    });
  } finally {
    db.close();
  }
};

const opened = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    // it outlives the app's name, so the name is not in it
    const request = indexedDB.open('added-pictures', 1);
    request.addEventListener('upgradeneeded', () =>
      request.result.createObjectStore(STORE),
    );
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error));
  });
const STORE = 'pictures';

interface Kept {
  at:   number;
  blob: Blob;
}
