import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { isFree, serveBlueprint } from './blueprint-server.mjs';
import { app, drive } from './drive.mjs';

/** the check's own name, and the port and the part it was given, one of `parts` when it has some */
export const asked = (parts) => {
  const [ , file, port, part ] = process.argv;
  const name = basename(file, '.mjs');
  if (Number(port) && (parts === undefined || parts.includes(part)))
    return { name, part, port: Number(port) };
  console.error(`${ name }: <port>${ parts ? ` ${ parts.join('|') }` : '' }`);

  return process.exit(2);
};

/** the server with this pid was given a folder of this room */
const isOf = (pid, root) =>
  execFileSync('ps', [ 'eww', '-p', String(pid), '-o', 'command=' ], {
    encoding: 'utf8',
  }).includes(`VELLUM_DESIGNS=${ root }`);

/**
 * A check's own temp folder: empty `repos`, a design for each of `designs`, whose screens are `file: [ width, height, html ]`, and a
 * browser on its port. `serve` starts its server; `close` leaves nothing behind.
 */
export const openRoom = async ({
  designs = {},
  parts,
  repos = [ 'frame' ],
} = {}) => {
  const { name, part, port } = asked(parts);
  // whatever answers there at the end is ended, so nobody else may from the start
  if (!(await isFree(port))) throw new Error(`port ${ port } is taken`);
  const root = mkdtempSync(join(tmpdir(), `vellum-${ name }-`));

  for (const dir of [ ...repos, 'designs', 'none' ]) mkdirSync(join(root, dir));

  for (const [ design, screens ] of Object.entries(designs)) {
    const dir = join(root, 'designs', design);
    mkdirSync(join(dir, 'takes'), { recursive: true });
    mkdirSync(join(dir, 'replies'));
    writeFileSync(
      join(dir, 'decisions.json'),
      JSON.stringify({ decisions: [], screens: 'takes', round: 1 }),
    );
    writeFileSync(
      join(dir, 'takes/canvas.json'),
      JSON.stringify({
        boards: Object.fromEntries(
          Object.entries(screens).map(([ file, [ w, h ]]) => [
            file,
            { h, title: file.replace('.dc.html', ''), w, x: 0, y: 0 },
          ]),
        ),
      }),
    );

    for (const [ file, [ , , html ]] of Object.entries(screens))
      writeFileSync(join(dir, 'takes', file), html);
  }
  const url = `http://localhost:${ port }`;
  // the command means the server of its own port, and starts it when none is up
  const { VELLUM_URL: _others, ...inherited } = process.env;
  const env = {
    ...inherited,
    PORT:           String(port),
    VELLUM_DATA:    join(root, 'data'),
    VELLUM_DESIGNS: join(root, 'designs'),
    VELLUM_REPOS:   repos.map((repo) => join(root, repo)).join(':'),
  };
  const driven = drive(port, join(root, 'none'), `${ name }-${ port }`);
  let child;
  const serve = async (more = {}) => {
    child = await serveBlueprint({ ...env, ...more });

    return child;
  };
  const kill = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const gone = new Promise((resolve) => {
        child.on('exit', resolve);
      });
      child.kill('SIGKILL');

      return gone;
    }
    // one that a command started is no child of this script: its health says its pid, and its designs that it is this room's
    const { pid } = await fetch(`${ url }/api/health`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((answer) => answer.json())
      .catch(() => ({}));
    if (!pid || !isOf(pid, root)) return;
    process.kill(pid, 'SIGKILL');
    await driven.until(() => isFree(port), Boolean);
  };

  const call = async (path, body) =>
    (
      await fetch(`${ url }/api/blueprints${ path }`, {
        ...(body && {
          body:    JSON.stringify(body),
          headers: { 'content-type': 'application/json' },
          method:  'POST',
        }),
      })
    ).json();

  return {
    ...driven,
    /** `path` under `/api/blueprints`; with a body it is posted */
    call,
    /** where this browser keeps which of its levels are open */
    levelsKey: async (name) =>
      `vellum-open:${ (await call(`/${ name }`)).storeId }`,
    close: async () => {
      // what the check itself says is not to be covered by any of these
      for (const [ what, end ] of [
        [ 'the server', kill ],
        [ 'its folder', () => rmSync(root, { force: true, recursive: true }) ],
        [ 'the browser', () => driven.ab('close') ],
      ])
        try {
          await end();
        } catch (error) {
          console.error(`${ what } stays: ${ error.message }`);
        }
    },
    env,
    fileOf: (blueprint, repo = 'frame') =>
      join(root, repo, 'vellum', `${ blueprint }.blueprint.json`),
    kill,
    part,
    port,
    root,
    serve,
    url,
    /** the real command; `to` is the server it is told of */
    vellum: (args, input = '', to = undefined) =>
      new Promise((resolve) => {
        const run = execFile(
          process.execPath,
          [ 'cli/vellum.ts', ...args ],
          { cwd: app, env: { ...env, ...(to && { VELLUM_URL: to }) } },
          (error, out, err) =>
            resolve({
              code: error?.code ?? 0,
              err:  err.trim(),
              out:  out.trim(),
            }),
        );
        run.stdin.end(input);
      }),
  };
};
