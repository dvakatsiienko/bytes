import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';

import { boardFiles, IN_BOARD } from '../../wire/index.ts';
import { lockOf, withScript } from '../awake/index.ts';
import type { openSeals } from '../awake/index.ts';
import { isInside } from '../inside.ts';
import { askAgain, boardsDirOf, readAsks } from '../store/index.ts';
import { isAskedFromElsewhere, pathInside } from './guards.ts';
import type { OpenJob } from './jobs.ts';
import { send, sendFile } from './respond.ts';

/**
 * A file of a job's boards folder, `/boards/<job>/<seal>/<file>`. Every answer
 * takes the origin away from the page it is opened as (ADR-0007), in a frame and
 * in a tab alike. A link to a board has no seal, so it is led to the one that has.
 */
export const sendBoard = async (
  { dist, runtime, sealOf }: Served,
  job: OpenJob,
  name: string,
  path: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  const { host = '', 'sec-fetch-dest': dest } = req.headers;
  const seal = sealOf(name);
  const files = boardFiles(name, seal);
  const isSealed = path[ 0 ] === seal;
  if (!isSealed) {
    if (isAskedFromElsewhere(req))
      return send(res, 403, { error: 'only vellum’s own page asks for that' });
    if (dest === 'document' || dest === 'iframe') {
      const { search } = new URL(req.url ?? '/', 'http://vellum');
      res.writeHead(302, {
        'cache-control': 'no-store',
        location:        `${ files }${ path.join('/') }${ search }`,
      });
      res.end();

      return;
    }
  }
  const lock = lockOf(host, files, runtime);
  const asked = (isSealed ? path.slice(1) : path).join('/');
  // every board loads the canvas runtime as ./support.js
  if (asked === 'support.js') {
    if (!(await sendFile(res, runtime, 'no-cache', lock)))
      send(res, 404, {
        error: `no runtime at ${ runtime } — AGENTS.md: the runtime`,
      });

    return;
  }
  const dir = boardsDirOf(job.dir, await readAsks(job.dir));
  const isSent = await askAgain(async () => {
    if (asked === IN_BOARD)
      return (
        (await sendFile(res, join(dist, IN_BOARD), 'no-cache', lock)) ||
        undefined
      );
    const file = pathInside(dir, asked);
    // a link in the folder leads no further than the folder itself may
    if (!(file && isInside(dirname(job.dir), file))) return undefined;
    if (!(dest === 'iframe' && file.endsWith('.html')))
      return (await sendFile(res, file, 'no-store', lock)) || undefined;
    const html = await readFile(file, 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      },
    );
    if (html === undefined) return undefined;
    res.writeHead(200, {
      ...lock,
      'cache-control': 'no-store',
      'content-type':  'text/html; charset=utf-8',
    });
    res.end(withScript(html, `<script src="${ files }${ IN_BOARD }"></script>`));

    return true;
  });
  if (!isSent) send(res, 404, { error: `no board file ${ asked }` });
};

interface Served {
  /** the built page, with our script for the boards beside it */
  dist:    string;
  runtime: string;
  sealOf:  ReturnType<typeof openSeals>;
}
