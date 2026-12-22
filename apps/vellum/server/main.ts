import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { createVellum } from './http/index.ts';
import { appDir, jobsRootOf, portOf, serverCode } from './place.ts';

/** vellum's server on localhost: this checkout's port, this checkout's jobs */

const stop = (message: string): never => {
  console.error(`vellum: ${ message }`);
  process.exit(2);
};

const port = portOf();
const jobs =
  jobsRootOf() ??
  stop(
    'a worktree never serves the real jobs: set VELLUM_JOBS to a folder of copies',
  );
if (!existsSync(jobs)) stop(`no jobs folder at ${ jobs }`);

const vellum = createVellum({
  dist:   join(appDir, 'dist'),
  health: {
    app:     'vellum',
    code:    serverCode(),
    jobs,
    pid:     process.pid,
    started: new Date().toISOString(),
  },
  runtime: join(appDir, '.runtime/dc-runtime.js'),
});

const server = createServer(vellum.handle);
server.on('error', (error: NodeJS.ErrnoException) =>
  stop(error.code === 'EADDRINUSE' ? `port ${ port } is taken` : error.message),
);
// by name, as the links have it: typed words are kept by the browser for this very address
server.listen(port, 'localhost', () =>
  console.log(`vellum: http://localhost:${ port }, jobs in ${ jobs }`),
);
