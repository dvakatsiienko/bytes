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

/** typed words that an earlier build had no room for in localStorage, by their store and line: read and left as they are, for that build */
export const oldWords = async () => {
  const names = await inOldStore('readonly', (store) => store.getAllKeys());
  const lines = await inOldStore('readonly', (store) => store.getAll());

  return names.map(
    (name, index) => [ name as [string, string], lines[ index ] ] as const,
  );
};
const inOldStore = createDisk('unsaved-words', 'words');
