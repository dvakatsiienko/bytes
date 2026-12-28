import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isFree, serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

/** the port and the part a check was given, one of `parts` when it has some */
export const asked = (name, parts) => {
  const [ , , port, part ] = process.argv;
  if (Number(port) && (parts === undefined || parts.includes(part)))
    return { part, port: Number(port) };
  console.error(`${ name }: <port>${ parts ? ` ${ parts.join('|') }` : '' }`);

  return process.exit(2);
};

/**
 * A check's own temp folder: empty `repos`, a design for each of `jobs`, whose boards are `file: [ width, height, html ]`, and a
 * browser on `port`. `serve` starts its server; `close` leaves nothing behind.
 */
export const openRoom = async (
  name,
  port,
  { jobs = {}, repos = [ 'frame' ] } = {},
) => {
  // whatever answers there at the end is ended, so nobody else may from the start
  if (!(await isFree(port))) throw new Error(`port ${ port } is taken`);
  const root = mkdtempSync(join(tmpdir(), `vellum-canvas-${ name }-`));

  for (const dir of [ ...repos, 'jobs', 'none' ]) mkdirSync(join(root, dir));

  for (const [ job, boards ] of Object.entries(jobs)) {
    const dir = join(root, 'jobs', job);
    mkdirSync(join(dir, 'takes'), { recursive: true });
    mkdirSync(join(dir, 'replies'));
    writeFileSync(
      join(dir, 'asks.json'),
      JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
    );
    writeFileSync(
      join(dir, 'takes/canvas.json'),
      JSON.stringify({
        boards: Object.fromEntries(
          Object.entries(boards).map(([ file, [ w, h ]]) => [
            file,
            { h, title: file.replace('.dc.html', ''), w, x: 0, y: 0 },
          ]),
        ),
      }),
    );

    for (const [ file, [ , , html ]] of Object.entries(boards))
      writeFileSync(join(dir, 'takes', file), html);
  }
  const url = `http://localhost:${ port }`;
  // the command means the server of its own port, and starts it when none is up
  const { VELLUM_URL: _others, ...inherited } = process.env;
  const env = {
    ...inherited,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: repos.map((repo) => join(root, repo)).join(':'),
  };
  const driven = drive(port, join(root, 'none'), `canvas-${ name }-${ port }`);
  let child;
  const serve = async (more = {}) => {
    child = await serveCanvas({ ...env, ...more });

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
    // one that a command started is no child of this script; its health says its pid
    const { pid } = await fetch(`${ url }/api/health`).then(
      (answer) => answer.json(),
      () => ({}),
    );
    if (pid) process.kill(pid, 'SIGKILL');

    return driven.until(() => isFree(port), Boolean);
  };

  return {
    ...driven,
    /** `path` under `/api/canvases`; with a body it is posted */
    call: async (path, body) =>
      (
        await fetch(`${ url }/api/canvases${ path }`, {
          ...(body && {
            body:    JSON.stringify(body),
            headers: { 'content-type': 'application/json' },
            method:  'POST',
          }),
        })
      ).json(),
    close: async () => {
      driven.ab('close');
      await kill();
      rmSync(root, { force: true, recursive: true });
    },
    env,
    fileOf: (canvas, repo = 'frame') =>
      join(root, repo, 'vellum', `${ canvas }.canvas.json`),
    kill,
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
