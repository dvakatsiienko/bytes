/** the browser's own store on the disk, IndexedDB: it has room where localStorage has none. One table a store */
export const createDisk =
  (name: string, table: string) =>
  /** one call on it, over once it is on the disk */
  async <T>(
    mode: IDBTransactionMode,
    ask: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await opened(name, table);
    try {
      return await new Promise((resolve, reject) => {
        const change = db.transaction(table, mode, { durability: 'strict' });
        const request = ask(change.objectStore(table));
        change.addEventListener('complete', () => resolve(request.result));
        change.addEventListener('abort', () => reject(change.error));
      });
    } finally {
      db.close();
    }
  };

const opened = (name: string, table: string) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.addEventListener('upgradeneeded', () =>
      request.result.createObjectStore(table),
    );
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error));
  });

/** typed words that localStorage had no room for, by their store and line. It outlives the app's name, so the name is not in it */
export const onWordsDisk = async <T>(
  mode: IDBTransactionMode,
  ask: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      wordsDisk(mode, ask),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('the disk does not answer')),
          ANSWER_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};
const wordsDisk = createDisk('unsaved-words', 'words');
/** a disk that says nothing for so long has not kept them, as far as he can know */
const ANSWER_MS = 3000;
