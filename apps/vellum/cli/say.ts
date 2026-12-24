/**
 * Says parts for a Monitor to read, and gives it time: it makes one event of
 * what lands within 200 ms, and takes ten in a row and then one every 2 s
 * (measured, 2026-12-24); what is past that never comes. A print knows nothing
 * of the one before, so the time is kept here, over all of them.
 */
export const newSay = (write: (text: string) => Promise<void>) => {
  let last = -Infinity;
  /** how many may go out in a row right now */
  let room = ROW;

  return async (parts: readonly string[]) => {
    for (const part of parts) {
      const now = performance.now();
      room = Math.min(ROW, room + (now - last) / NEXT_MS);
      const wait = Math.max(last + PART_MS - now, (1 - room) * NEXT_MS);
      if (wait > 0)
        await new Promise((resolve) => {
          setTimeout(resolve, wait);
        });
      room += Math.max(wait, 0) / NEXT_MS - 1;
      last = now + Math.max(wait, 0);
      await write(part);
    }
  };
};

/** resolves once the words are out of this process; a closed pipe fails here, and nothing is marked */
export const toStdout = (text: string) => {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${ text }\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
};

const PART_MS = 400;
const NEXT_MS = 2200;
const ROW = 8;
