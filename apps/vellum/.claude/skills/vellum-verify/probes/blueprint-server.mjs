import { spawn } from 'node:child_process';

import { app } from './drive.mjs';

/**
 * A blueprint server of a check's own on `env.PORT`. A server that is there already
 * would answer in its place, and take the check's drawings: then nothing starts.
 */
export const serveBlueprint = async (env) => {
  const child = spawn(process.execPath, [ 'server/main.ts' ], {
    cwd:   app,
    env,
    stdio: 'ignore',
  });

  for (let tries = 0; tries < 100; tries += 1) {
    const pid = await fetch(`http://localhost:${ env.PORT }/api/health`)
      .then((answer) => answer.json())
      .then(
        (health) => health.pid,
        () => undefined,
      );
    if (pid === child.pid) return child;
    if (pid !== undefined || child.exitCode !== null) break;
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  child.kill('SIGKILL');
  throw new Error(`port ${ env.PORT } is taken, or no server starts there`);
};

/** nothing answers on it */
export const isFree = (port) =>
  fetch(`http://localhost:${ port }/api/health`).then(
    () => false,
    () => true,
  );
