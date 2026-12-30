import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

import {
  addressInOurs,
  blueprintName,
  LED_HERE,
  screenFiles,
  STORE_ID,
} from '../../wire/index.ts';
import type { Health } from '../../wire/index.ts';
import {
  findScreen,
  openAwake,
  openPictures,
  openSeals,
} from '../awake/index.ts';
import { openBlueprints } from '../blueprint/index.ts';
import { designPictures } from '../store/index.ts';
import { routeAddedPicture } from './added-picture.ts';
import { sendAwake } from './awake-api.ts';
import { routeBlueprint } from './blueprint-api.ts';
import { openBlueprintNews } from './blueprint-news.ts';
import { routeDesign } from './design-api.ts';
import { openDesigns, streamChanges } from './designs.ts';
import {
  decoded,
  isAskedFromElsewhere,
  isTabHost,
  isTrustedRequest,
  pathInside,
} from './guards.ts';
import { send, sendError, sendFile } from './respond.ts';
import { sendScreen } from './screens-api.ts';

/**
 * vellum's server, as one request handler:
 *
 *   GET  /api/health                 which server this is, which code it runs, and which build of the page it hands out
 *   GET  /api/designs                   the names of the designs
 *   GET  /api/designs/<design>             the design: screens, decisions, answers, states
 *   GET  /api/designs/<design>/events      a line each time the design changes; `?wait` says that a `vellum wait` follows it
 *   POST /api/designs/<design>/answer      {id, pick, note, …} — dima's answer, or a note saved on leaving the line
 *   POST /api/designs/<design>/reopen      {id} — drops the answer
 *   POST /api/designs/<design>/send        {} — «send to designer»: hands the round's answers to the designer
 *   POST /api/designs/<design>/round       {} — the designer's round is announced, its new decisions stamped
 *   POST /api/designs/<design>/printing    {sent, pid} — a `wait` begins to print that handover
 *   POST /api/designs/<design>/delivered   {sent, pid} — a `wait` printed that handover
 *   POST /api/designs/<design>/mark        {decisions, as, version} — answers are seen, or applied; says which it could not mark
 *   POST /api/designs/<design>/comments    {by, writes} — what dima or an agent says about elements; says which it could not take
 *   POST /api/designs/<design>/comments/claim        {by} — an agent takes on all that wait for one
 *   POST /api/designs/<design>/comments/read         {by, comments?} — an agent reads them, all open ones or the named
 *   POST /api/designs/<design>/comments/handed-over  {handover} — a `wait` asks for the comments of that handover
 *   POST /api/designs/<design>/clear       {} — the finished rounds go to the Trash
 *   GET  /api/blueprints               the blueprints, by name and repo
 *   PUT  /api/designs/<design>/pictures/<id>.<kind>   a picture dima adds to his words, before the words; GET hands it back
 *   GET  /api/deleted-blueprints       the ones he deleted, the last one first; each by the folder it lies in, which names it in a call
 *   POST /api/blueprints               {name, repo} — a new, empty one
 *   GET  /api/blueprints/<name>        its parts, and what is wrong with its file
 *   GET  /api/blueprints/<name>/events  a line each time its file changes, comes or goes
 *   POST /api/blueprints/<name>/edit   one change; says whether it is saved, refused or not known
 *   GET  /api/blueprints/<name>/kept   the drawings git or a hand replaced
 *   POST /api/blueprints/<name>/recover  {name, to?, undoes?} — one that was replaced; `last` brings back a deleted one, as `to` where its name is taken
 *   POST /api/blueprints/<name>/rename     {to} — with all that was said and done on it
 *   POST /api/blueprints/<name>/rename-deleted  {to, undoes?} — a deleted one, in the archive alone
 *   POST /api/blueprints/<name>/delete     into the archive, with all that was said and done on it
 *   POST /api/blueprints/<name>/comments, comments/claim, comments/read, PUT and GET pictures/<id>.<kind>   as a design's
 *   POST /api/blueprints/<name>/send           {key} — wakes the agent that waits
 *   POST /api/blueprints/<name>/handovers, printed   a `wait` asks for what it has not printed, and says that it did
 *   GET  /api/blueprints/<name>/screens         the screen of a design each screen part means, or why there is none
 *   POST /api/blueprints/<name>/screens/wake    {id} — that screen runs, under a key of its own
 *   POST /api/blueprints/<name>/screens/sleep   {key} — and the key is dead
 *   POST /api/blueprints/<name>/screens/in-view {ids, theme} — he looks at them, so their pictures are kept new
 *   GET  /api/blueprints/<name>/screens/<id>/<theme>.png   a screen's picture
 *   GET  /awake/<key>/               the page a picture of it is taken in
 *   GET  /awake/<key>/<file>         a file of a screen that runs on a blueprint, locked: `awake/awake.ts`
 *   GET  /screens/<design>/<seal>/<file>  a screen file, its assets, `support.js` (the runtime) and our script, all locked: `screens-api.ts`; a link with no seal leads there, in a tab to `screens.localhost`
 *   GET  anything else               the built page
 *
 * Trust: the designs folder comes from the server's own env, a design is one the
 * folder lists, and a file must stay inside the folder it is asked from. The
 * repos come from the env too, and a blueprint is a name in them, never a path.
 */
export const createVellum = (options: VellumOptions) => {
  const designs = openDesigns(options.health.designs);
  const blueprints = openBlueprints({
    ...options.blueprints,
    shapeOf: async (says) => {
      const screen = await findScreen(designs.dirOf, says);

      return 'why' in screen ? undefined : [ screen.w, screen.h ];
    },
  });
  const news = openBlueprintNews(options.blueprints.repos);
  const awake = openAwake(options.runtime);
  const sealOf = openSeals();
  const pictures = openPictures(awake);

  const route = async (req: IncomingMessage, res: ServerResponse) => {
    const { pathname, searchParams } = new URL(req.url ?? '/', 'http://vellum');
    // the designer's command listens, never a page: a link to this address must not pass for it
    const isWait =
      searchParams.has('wait') && req.headers[ 'sec-fetch-site' ] === undefined;
    const [ , area = '', kind, name = '', ...rest ] = pathname.split('/');
    // the name a screen has in a tab: vellum itself is not there
    if (area !== 'screens' && isTabHost(req.headers.host))
      return send(res, 404, { error: 'only a design’s screen is opened here' });
    if (area === 'api' && isAskedFromElsewhere(req))
      return send(res, 403, { error: 'only vellum’s own page asks for that' });
    if (area === 'api' && kind === 'health')
      return send(res, 200, {
        ...options.health,
        blueprints: options.blueprints,
        page:       await readFile(join(options.dist, '.code'), 'utf8').catch(
          () => '',
        ),
      });
    if (area === 'api' && kind === 'designs') {
      if (name === '') return send(res, 200, await designs.names());
      const design = await designs.find(decoded(name));
      if (!design) return send(res, 404, { error: noDesign(name) });

      // `events` is followed by a `wait` and by any page alike, and only the first is the designer
      if (rest.join('/') === 'events' && req.method === 'GET')
        return streamChanges(design, res, isWait);

      if (
        await routeAddedPicture(
          designPictures(design.dir),
          rest.map(decoded),
          req,
          res,
        )
      )
        return;

      return routeDesign(
        design,
        () => screenFiles(decoded(name), sealOf(decoded(name))),
        rest.join('/'),
        req,
        res,
      );
    }
    if (area === 'api' && kind === 'deleted-blueprints' && req.method === 'GET')
      return send(res, 200, blueprints.deleted());
    if (area === 'api' && kind === 'blueprints') {
      const blueprint = blueprintName.safeParse(decoded(name));
      if (
        rest.join('/') === 'events' &&
        req.method === 'GET' &&
        blueprint.success
      )
        return news.listen(
          blueprint.data,
          res,
          isWait ? { storeId: req.headers[ STORE_ID ]?.toString() } : undefined,
        );

      return routeBlueprint(
        { awake, blueprints, designs, news, pictures },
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
    if (area === 'screens') {
      const design = await designs.find(decoded(kind ?? ''));
      if (!design) return send(res, 404, { error: noDesign(kind ?? '') });

      return sendScreen(
        { ...options, sealOf },
        design,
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
      req.url = addressInOurs(req.url ?? '/', req.method === 'GET');
      if (!isTrustedRequest(req)) {
        send(res, 403, {
          error:
            'this server answers on localhost, and takes writes from its own page alone, as json',
        });

        return;
      }
      route(req, res).catch((error: unknown) =>
        sendError(res, error, req.method),
      );
    },
    /** once it listens: a second server finds the port taken, and must not have touched a drawing before */
    start: blueprints.start,
    stop:  () => {
      designs.stop();
      news.stop();
      pictures.stop();
    },
  };
};

const noDesign = (name: string) => `no design named ${ decoded(name) }`;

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
  // a screen can lead its own frame away, and the page round it is what stops that;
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
  blueprints: Omit<Parameters<typeof openBlueprints>[ 0 ], 'shapeOf'>;
  /** the built page */
  dist:       string;
  health:     Omit<Health, 'blueprints'>;
  /** the canvas runtime every screen loads as ./support.js; it lives beside the app, out of git */
  runtime:    string;
}
