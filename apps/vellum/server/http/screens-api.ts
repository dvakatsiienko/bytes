import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';

import { IN_SCREEN, screenFiles } from '../../wire/index.ts';
import { lockOf, tabLockOf, withScript } from '../awake/index.ts';
import type { openSeals } from '../awake/index.ts';
import { isInside, realOf } from '../inside.ts';
import {
  askAgain,
  InputError,
  readDecisions,
  screensDirOf,
} from '../store/index.ts';
import type { OpenDesign } from './designs.ts';
import {
  isAskedFromElsewhere,
  isTabHost,
  pathInside,
  tabHostOf,
} from './guards.ts';
import { send, sendFile } from './respond.ts';

/**
 * A file of a design's screens folder, `/screens/<design>/<seal>/<file>`. In a frame of
 * vellum's a screen has no origin (ADR-0007). In a tab it has one, of another name
 * than vellum's. A link to a screen has no seal, so it is led to the address that has.
 */
export const sendScreen = async (
  { dist, runtime, sealOf }: Served,
  design: OpenDesign,
  name: string,
  path: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  const { host = '', 'sec-fetch-dest': dest } = req.headers;
  const seal = sealOf(name);
  const files = screenFiles(name, seal);
  const isSealed = path[ 0 ] === seal;
  const isTab = isTabHost(host);
  if (!isSealed && (isTab || isAskedFromElsewhere(req)))
    return send(res, 403, { error: 'only vellum’s own page asks for that' });
  if ((dest === 'document' && !isTab) || (dest === 'iframe' && !isSealed)) {
    const { search } = new URL(req.url ?? '/', 'http://vellum');
    const at = dest === 'document' ? `http://${ tabHostOf(host) }` : '';
    res.writeHead(302, {
      'cache-control': 'no-store',
      location:        `${ at }${ files }${ (isSealed ? path.slice(1) : path).join('/') }${ search }`,
    });
    res.end();

    return;
  }
  const { 'access-control-allow-origin': toAll, ...shut } = (
    isTab ? tabLockOf : lockOf
  )(host, files, runtime);
  // an old browser does not say who asks, so only the seal opens a file to a page of no origin
  const lock = isSealed
    ? { ...shut, 'access-control-allow-origin': toAll }
    : shut;
  const asked = (isSealed ? path.slice(1) : path).join('/');
  // every screen loads the canvas runtime as ./support.js
  if (asked === 'support.js') {
    if (!(await sendFile(res, runtime, 'no-cache', lock)))
      send(res, 404, {
        error: `no runtime at ${ runtime } — AGENTS.md: the runtime`,
      });

    return;
  }
  const dir = screensDirOf(design.dir, await readDecisions(design.dir));
  // the design's own folder holds what he said in it, and a screen can read all of the folder it lies in
  if (dirname(realOf(dir)) === realOf(dirname(design.dir)))
    throw new InputError(`${ name } has no folder of its own for its screens`);
  const isSent = await askAgain(async () => {
    if (asked === IN_SCREEN)
      return (
        (await sendFile(res, join(dist, IN_SCREEN), 'no-cache', lock)) ||
        undefined
      );
    const file = pathInside(dir, asked);
    // a link in it leads to no other folder: a screen reads all that is served here
    if (!(file && isInside(dir, file))) return undefined;
    if (isTab || !(dest === 'iframe' && file.endsWith('.html')))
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
    res.end(withScript(html, `<script src="${ files }${ IN_SCREEN }"></script>`));

    return true;
  });
  if (!isSent) send(res, 404, { error: `no screen file ${ asked }` });
};

interface Served {
  /** the built page, with our script for the screens beside it */
  dist:    string;
  runtime: string;
  sealOf:  ReturnType<typeof openSeals>;
}
