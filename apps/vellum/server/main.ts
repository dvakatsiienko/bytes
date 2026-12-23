import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';

import { createVellum } from './http/index.ts';
import {
  appDir,
  dataDirOf,
  jobsRootOf,
  portOf,
  reposOf,
  serverCode,
} from './place.ts';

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

const repos = reposOf();
if (new Set(repos.map((repo) => basename(repo))).size < repos.length)
  stop(
    'two repos of VELLUM_REPOS have one name, and a canvas says its repo by it',
  );

const vellum = createVellum({
  canvases: { data: dataDirOf(), repos },
  dist:     join(appDir, 'dist'),
  health:   {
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
server.listen(port, 'localhost', () => {
  console.log(`vellum: http://localhost:${ port }, jobs in ${ jobs }`);
  vellum.start();
});
