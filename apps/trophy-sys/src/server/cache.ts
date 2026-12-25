const TTL_MS = 60_000;

interface Entry {
  expiresAt: number;
  value:     Promise<unknown>;
}

const entries = new Map<string, Entry>();

/**
 * The promise is what is kept, so two pages asking for the same key at once
 * share one PSN read. A failure is dropped: the next caller asks again.
 *
 * A read still running when `cacheClear` lands holds an entry the map has let
 * go of. It answers whoever was waiting for it and can put nothing back.
 */
export const cached = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && hit.expiresAt > now) return hit.value as Promise<T>;

  // Swept on write, not just on read: a key nobody asks for a second time would
  // otherwise sit here for the life of the process, and game ids come from the
  // url, so the set is not closed.
  for (const [ staleKey, entry ] of entries)
    if (entry.expiresAt <= now) entries.delete(staleKey);

  const value = load();
  const entry: Entry = { expiresAt: now + TTL_MS, value };
  entries.set(key, entry);

  value.then(
    () => {
      entry.expiresAt = Date.now() + TTL_MS;
    },
    () => {
      if (entries.get(key) === entry) entries.delete(key);
    },
  );

  return value;
};

export const cacheClear = () => entries.clear();
