import { spawnSync } from 'node:child_process';

import { newSay, toStdout } from './say.ts';
import type { Hands } from './wait-core.ts';

/** what a `wait` does on this mac */
export const hands: Hands = {
  isRunning: (printer) => printer.pid === process.pid || isRunning(printer),
  retryMs:   500,
  say:       newSay(toStdout),
  stop:      (why) => {
    console.error(`vellum: wait stopped — ${ why }`);
    process.exit(1);
  },
  warn: (words) => console.error(`vellum: ${ words }`),
};

/** another one that still runs. The system gives a pid out again, so the program there must be older than the line that names it */
export const isRunning = ({ at, pid }: { at: string; pid: number }) => {
  if (pid === 0 || pid === process.pid) return false;
  const { stdout } = spawnSync('ps', [ '-o', 'lstart=', '-p', String(pid) ], {
    encoding: 'utf8',
    env:      { ...process.env, LC_ALL: 'C' },
  });
  const started = Date.parse(stdout.trim());

  return started <= Date.parse(at);
};
