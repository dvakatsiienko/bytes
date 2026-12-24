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
    // the kind of lock that is taken in one step: of two servers that start at once, one always has it
    lock.exec('BEGIN IMMEDIATE');
  } catch (error) {
    lock.close();
    if ((error as { errcode?: number }).errcode !== BUSY) throw error;

    return { heldBy: holderOnce(says) };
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

/** who has it says so a moment after it took the lock: until then the file names the one before, or nobody */
const holderOnce = (path: string): string => {
  for (let looks = 0; looks < LOOKS; looks += 1) {
    const holder = holderIn(path);
    if (holder) return `the server at ${ holder.url }, pid ${ holder.pid }`;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LOOK_MS);
  }

  return 'another server';
};
const LOOKS = 20;
const LOOK_MS = 25;
const holderIn = (path: string): Holder | undefined => {
  try {
    const holder = JSON.parse(readFileSync(path, 'utf8')) as Holder;
    // throws when no such process runs
    process.kill(holder.pid, 0);

    return holder;
  } catch {
    return undefined;
  }
};

interface Holder {
  pid: number;
  url: string;
}
type Held = { heldBy: string } | { letGo: () => void };
