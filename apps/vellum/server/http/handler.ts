import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

import { boardFiles, canvasName, LED_HERE } from '../../wire/index.ts';
import type { Health } from '../../wire/index.ts';
import {
  findBoard,
  openAwake,
  openPictures,
  openSeals,
} from '../awake/index.ts';
import { openCanvases } from '../canvas/index.ts';
import { jobPictures } from '../store/index.ts';
import { routeAddedPicture } from './added-picture.ts';
import { sendAwake } from './awake-api.ts';
import { sendBoard } from './boards-api.ts';
import { routeCanvas } from './canvas-api.ts';
import { openCanvasNews } from './canvas-news.ts';
import {
  decoded,
  isAskedFromElsewhere,
  isTabHost,
  isTrustedRequest,
  pathInside,
} from './guards.ts';
import { routeJob } from './job-api.ts';
import { openJobs, streamChanges } from './jobs.ts';
import { send, sendError, sendFile } from './respond.ts';

/**
 * vellum's server, as one request handler:
 *
 *   GET  /api/health                 which server this is, which code it runs, and which build of the page it hands out
 *   GET  /api/jobs                   the names of the jobs
 *   GET  /api/jobs/<job>             the job: boards, asks, answers, states
 *   GET  /api/jobs/<job>/events      a line each time the job changes; `?wait` says that a `vellum wait` follows it
 *   POST /api/jobs/<job>/answer      {id, pick, note, …} — dima's answer, or a note saved on leaving the line
 *   POST /api/jobs/<job>/reopen      {id} — drops the answer
 *   POST /api/jobs/<job>/send        {} — «send to designer»: hands the round's answers to the designer
 *   POST /api/jobs/<job>/round       {} — the designer's round is announced, its new asks stamped
 *   POST /api/jobs/<job>/printing    {sent, pid} — a `wait` begins to print that handover
 *   POST /api/jobs/<job>/delivered   {sent, pid} — a `wait` printed that handover
 *   POST /api/jobs/<job>/mark        {asks, as, version} — answers are seen, or applied; says which it could not mark
 *   POST /api/jobs/<job>/comments    {by, writes} — what dima or an agent says about elements; says which it could not take
 *   POST /api/jobs/<job>/comments/claim        {by} — an agent takes on all that wait for one
 *   POST /api/jobs/<job>/comments/read         {by, comments?} — an agent reads them, all open ones or the named
 *   POST /api/jobs/<job>/comments/handed-over  {handover} — a `wait` asks for the comments of that handover
 *   POST /api/jobs/<job>/clear       {} — the finished rounds go to the Trash
 *   GET  /api/canvases               the canvases, by name and repo
 *   PUT  /api/jobs/<job>/pictures/<id>.<kind>   a picture dima adds to his words, before the words; GET hands it back
 *   POST /api/canvases               {name, repo} — a new, empty one
 *   GET  /api/canvases/<name>        its parts, and what is wrong with its file
 *   GET  /api/canvases/<name>/events  a line each time its file changes, comes or goes
 *   POST /api/canvases/<name>/edit   one change; says whether it is saved, refused or not known
 *   GET  /api/canvases/<name>/kept   the drawings git or a hand replaced
 *   POST /api/canvases/<name>/give-back  {name} — one of them again
 *   GET  /api/canvases/<name>/lost   the drawings with comments and no file that this one may have been
 *   POST /api/canvases/<name>/join   {was} — it is that one, renamed: its edits and comments come along
 *   POST /api/canvases/<name>/comments, comments/claim, comments/read, PUT and GET pictures/<id>.<kind>   as a job's
 *   POST /api/canvases/<name>/send           {key} — wakes the agent that waits
 *   POST /api/canvases/<name>/handovers, printed   a `wait` asks for what it has not printed, and says that it did
 *   GET  /api/canvases/<name>/boards         the design board each board part means, or why there is none
 *   POST /api/canvases/<name>/boards/wake    {id} — that board runs, under a key of its own
 *   POST /api/canvases/<name>/boards/sleep   {key} — and the key is dead
 *   POST /api/canvases/<name>/boards/in-view {ids, theme} — he looks at them, so their pictures are kept new
 *   GET  /api/canvases/<name>/boards/<id>/<theme>.png   a board's picture
 *   GET  /awake/<key>/               the page a picture of it is taken in
 *   GET  /awake/<key>/<file>         a file of a board that runs on a canvas, locked: `awake/awake.ts`
 *   GET  /boards/<job>/<seal>/<file>  a board file, its assets, `support.js` (the runtime) and our script, all locked: `boards-api.ts`; a link with no seal leads there, in a tab to `boards.localhost`
 *   GET  anything else               the built page
 *
 * Trust: the jobs folder comes from the server's own env, a job is one the
 * folder lists, and a file must stay inside the folder it is asked from. The
 * repos come from the env too, and a canvas is a name in them, never a path.
 */
export const createVellum = (options: VellumOptions) => {
  const jobs = openJobs(options.health.jobs);
  const canvases = openCanvases({
    ...options.canvases,
    shapeOf: async (says) => {
      const board = await findBoard(jobs.dirOf, says);

      return 'why' in board ? undefined : [ board.w, board.h ];
    },
  });
  const news = openCanvasNews(options.canvases.repos);
  const awake = openAwake(options.runtime);
  const sealOf = openSeals();
  const pictures = openPictures(awake);

  const route = async (req: IncomingMessage, res: ServerResponse) => {
    const { pathname, searchParams } = new URL(req.url ?? '/', 'http://vellum');
    // the designer's command listens, never a page: a link to this address must not pass for it
    const isWait =
      searchParams.has('wait') && req.headers[ 'sec-fetch-site' ] === undefined;
    const [ , area = '', kind, name = '', ...rest ] = pathname.split('/');
    // the name a board has in a tab: vellum itself is not there
    if (area !== 'boards' && isTabHost(req.headers.host))
      return send(res, 404, { error: 'only a design board is opened here' });
    if (area === 'api' && isAskedFromElsewhere(req))
      return send(res, 403, { error: 'only vellum’s own page asks for that' });
    if (area === 'api' && kind === 'health')
      return send(res, 200, {
        ...options.health,
        canvases: options.canvases,
        page:     await readFile(join(options.dist, '.code'), 'utf8').catch(
          () => '',
        ),
      });
    if (area === 'api' && kind === 'jobs') {
      if (name === '') return send(res, 200, await jobs.names());
      const job = await jobs.find(decoded(name));
      if (!job) return send(res, 404, { error: noJob(name) });

      // `events` is followed by a `wait` and by any page alike, and only the first is the designer
      if (rest.join('/') === 'events' && req.method === 'GET')
        return streamChanges(job, res, isWait);

      if (
        await routeAddedPicture(
          jobPictures(job.dir),
          rest.map(decoded),
          req,
          res,
        )
      )
        return;

      return routeJob(
        job,
        () => boardFiles(decoded(name), sealOf(decoded(name))),
        rest.join('/'),
        req,
        res,
      );
    }
    if (area === 'api' && kind === 'canvases') {
      const canvas = canvasName.safeParse(decoded(name));
      if (rest.join('/') === 'events' && req.method === 'GET' && canvas.success)
        return news.listen(canvas.data, res, isWait);

      return routeCanvas(
        { awake, canvases, jobs, news, pictures },
        [ name, ...rest ].map(decoded),
        req,
        res,
      );
    }
    if (area === 'api')
      return send(res, 404, { error: `no ${ req.method } ${ pathname }` });
    if (req.method !== 'GET')
      return send(res, 404, { error: 'only the api takes a write' });
    if (area === 'awake')
      return sendAwake(
        awake,
        options.runtime,
        [ kind ?? '', name, ...rest ],
        req,
        res,
      );
    if (area === 'boards') {
      const job = await jobs.find(decoded(kind ?? ''));
      if (!job) return send(res, 404, { error: noJob(kind ?? '') });

      return sendBoard(
        { ...options, sealOf },
        job,
        decoded(kind ?? ''),
        [ name, ...rest ],
        req,
        res,
      );
    }

    return sendPage(options.dist, pathname, req, res);
  };

  return {
    handle: (req: IncomingMessage, res: ServerResponse) => {
      if (!isTrustedRequest(req)) {
        send(res, 403, {
          error:
            'this server answers on localhost, and takes writes from its own page alone, as json',
        });

        return;
      }
      route(req, res).catch((error: unknown) => sendError(res, error));
    },
    /** once it listens: a second server finds the port taken, and must not have touched a drawing before */
    start: canvases.start,
    stop:  () => {
      jobs.stop();
      news.stop();
      pictures.stop();
    },
  };
};

const noJob = (name: string) => `no job named ${ decoded(name) }`;

/** a path with no file behind it is a place in the page */
const sendPage = async (
  dist: string,
  path: string,
  req: IncomingMessage,
  res: ServerResponse,
) => {
  const file = pathInside(dist, path);
  const page = join(dist, 'index.html');
  // the page by its own file name is the page too, and has its lock, however the path is written; the disk takes INDEX.HTML for it
  const isPage = file?.toLowerCase().endsWith('.html');
  const isAsset = path.startsWith('/assets/');
  if (
    file &&
    !isPage &&
    // a built asset carries its hash in its name
    (await sendFile(
      res,
      file,
      isAsset ? 'max-age=31536000, immutable' : 'no-cache',
    ))
  )
    return;
  if (isAsset) return send(res, 404, { error: `no ${ path } in this build` });
  // a board can lead its own frame away, and the page round it is what stops that;
  // led to this page itself, it would have its file opened here with vellum's rights
  const isSent = await sendFile(res, page, 'no-cache', {
    'content-security-policy': "frame-src 'self'; frame-ancestors 'none'",
    // another page led the tab here, maybe on a key of his that was meant for it: the page can't see that itself
    ...(isAskedFromElsewhere(req) ? { 'server-timing': LED_HERE } : {}),
  });
  if (!isSent)
    send(res, 503, { error: 'the page is not built: bun run page:build' });
};

interface VellumOptions {
  canvases: Omit<Parameters<typeof openCanvases>[ 0 ], 'shapeOf'>;
  /** the built page */
  dist:     string;
  health:   Omit<Health, 'canvases'>;
  /** the canvas runtime every board loads as ./support.js; it lives beside the app, out of git */
  runtime:  string;
}
