import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';

import { createVellum } from './http/index.ts';
import { holdFolder } from './one-server.ts';
import {
  appDir,
  dataDirOf,
  designsRootOf,
  portOf,
  reposOf,
  serverCode,
} from './place.ts';

/** vellum's server on localhost: this checkout's port, this checkout's designs */

const stop = (message: string): never => {
  console.error(`vellum: ${ message }`);
  process.exit(2);
};

const port = portOf();
const designs =
  designsRootOf() ??
  stop(
    'a worktree never serves the real designs: set VELLUM_DESIGNS to a folder of copies',
  );
if (!existsSync(designs)) stop(`no designs folder at ${ designs }`);

const repos = reposOf();
if (new Set(repos.map((repo) => basename(repo))).size < repos.length)
  stop(
    'two repos of VELLUM_REPOS have one name, and a blueprint says its repo by it',
  );

// before anything is read or written there
const data = dataDirOf();
const hold = (dir: string) => {
  try {
    return holdFolder(dir, {
      pid: process.pid,
      url: `http://localhost:${ port }`,
    });
  } catch (error) {
    return stop(
      `the drawings' folder ${ dir } can't be written: ${ (error as Error).message }`,
    );
  }
};
const held = data === undefined ? undefined : hold(data);
if (held && 'heldBy' in held)
  stop(
    `the drawings' folder ${ data } is held by ${ held.heldBy }, and two servers would lose each other's edits: use that one, or set VELLUM_DATA to a folder of its own`,
  );

const vellum = createVellum({
  blueprints: { data, repos },
  dist:       join(appDir, 'dist'),
  health:     {
    app:     'vellum',
    code:    serverCode(),
    designs,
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
  console.log(`vellum: http://localhost:${ port }, designs in ${ designs }`);
  vellum.start();
});
