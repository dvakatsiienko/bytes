// the voice admin's server on 127.0.0.1: this mac's paths, the launchd job it may start, and the listening.
// usage: node server.ts [<control socket> [<read records>]] — a fake daemon's, so a worktree's page can save and shows
// the week the fake planted beside its socket
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { homedir } from 'node:os';

import { adminPaths, createAdmin } from './admin.ts';
import { speakPort } from './ports.ts';

// an explicit PORT wins, as in every bytes app
const port = Number(process.env.PORT ?? speakPort);
const paths = adminPaths({
  app:        import.meta.dirname,
  home:       homedir(),
  own:        process.argv[ 2 ],
  ownRecords: process.argv[ 3 ],
});

// the live daemon's own job, by its exact label
const JOB = `gui/${ process.getuid?.() }/com.dima.x-speak`;
const start = () =>
  new Promise<object>((resolve) => {
    execFile('launchctl', [ 'kickstart', JOB ], (error, _, stderr) =>
      resolve(
        error
          ? {
              error: `launchd did not start it (${ stderr.trim() || error.message }); by hand: launchctl kickstart ${ JOB }`,
            }
          : { ok: true },
      ),
    );
  });

createServer(
  createAdmin({ ...paths, start: paths.canStart ? start : undefined }),
).listen(port, '127.0.0.1', () =>
  console.log(`🔊 speak → http://127.0.0.1:${ port }`),
);
