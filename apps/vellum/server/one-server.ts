import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * One server a data folder: two would write one drawing at once, and one of the two edits would be gone though it was
 * called saved. The lock is the system's, on a file of the folder, so it goes with the process, however that ends, and
 * nobody has a file to delete. Node has no lock of its own for files, and its sqlite takes one.
 */
export const holdFolder = (dir: string, holder: Holder): Held => {
  mkdirSync(dir, { recursive: true });
  const says = join(dir, 'server.json');
  const lock = new DatabaseSync(join(dir, 'server.lock'), { timeout: 0 });
  try {
    lock.exec('BEGIN EXCLUSIVE');
  } catch (error) {
    lock.close();
    if ((error as { errcode?: number }).errcode !== BUSY) throw error;

    return { heldBy: holderIn(says) };
  }
  locks.add(lock);
  writeFileSync(says, `${ JSON.stringify(holder) }\n`);

  return {
    letGo: () => {
      locks.delete(lock);
      lock.close();
    },
  };
};
/** one that nothing refers to is closed when memory is cleared, and its lock is gone */
const locks = new Set<DatabaseSync>();
/** sqlite's word for a lock somebody else has */
const BUSY = 5;

/** it may be the one before, for the moment between the lock and this line */
const holderIn = (path: string): string => {
  try {
    const { pid, url } = JSON.parse(readFileSync(path, 'utf8')) as Holder;

    return `the server at ${ url }, pid ${ pid }`;
  } catch {
    return 'another server';
  }
};

interface Holder {
  pid: number;
  url: string;
}
type Held = { heldBy: string } | { letGo: () => void };
