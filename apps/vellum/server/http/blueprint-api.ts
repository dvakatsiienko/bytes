import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import {
  blueprintCommentsBody,
  blueprintEdit,
  claimBody,
  endsHold,
  handoversBody,
  holdBody,
  inViewBody,
  newBlueprintBody,
  printedBody,
  readCommentsBody,
  recoverBody,
  renameBody,
  sendBody,
  sleepBody,
  STORE_ID,
  themeName,
  wakeBody,
} from '../../wire/index.ts';
import type {
  AwakeScreen,
  BlueprintView,
  KeptDrawing,
} from '../../wire/index.ts';
import { findScreen, pathOf } from '../awake/index.ts';
import type { openAwake, openPictures } from '../awake/index.ts';
import { isAnother } from '../blueprint/index.ts';
import type { openBlueprints } from '../blueprint/index.ts';
import { GoneError, TakenError } from '../errors.ts';
import { InputError } from '../store/index.ts';
import { routeAddedPicture } from './added-picture.ts';
import { screensOn } from './awake-api.ts';
import type { openBlueprintNews } from './blueprint-news.ts';
import type { openDesigns } from './designs.ts';
import { asked, readBody, send, sendFile } from './respond.ts';

/** what can be asked of the blueprints; `path` is what follows `/api/blueprints`. The page and the command edit by the same call */
export const routeBlueprint = async (
  { awake, blueprints, designs, news, pictures }: Rooms,
  [ name = '', ...rest ]: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  if (name === '') {
    if (req.method === 'GET') return send(res, 200, blueprints.list());
    const body = asked(newBlueprintBody, await readBody(req));
    const made = await blueprints.create(body.name, body.repo, body.draw);
    if ('why' in made) throw new InputError(made.why);

    return send(res, 200, {
      ids:  Object.fromEntries(made.ids ?? []),
      name: made.name,
      repo: made.repo,
    });
  }
  // git may move the drawing while the words are on their way, and they go where it is then
  if (req.method === 'POST') await readBody(req);
  const isAsked = (what: string, method = 'POST') =>
    req.method === method && rest.join('/') === what;
  // the one place for every write: it was pressed on an earlier drawing of that name
  const meant = req.headers[ STORE_ID ]?.toString();
  const mustBeMeant = (there: { storeId: () => string | undefined }) => {
    if (meant !== undefined && there.storeId() !== meant)
      throw new GoneError(isAnother(name));
  };
  if (meant !== undefined) {
    const there = await blueprints.find(name);
    if (!('why' in there)) mustBeMeant(there);
  }
  /** both are heard on the pages and by every `wait`, of the old name and of the new one */
  if (isAsked('rename')) {
    const { to, undoes } = asked(renameBody, await readBody(req));
    const done = await blueprints.rename(name, to, undoes, meant);
    if ('why' in done) throw new InputError(done.why);
    news.tell(name);
    news.tell(to);

    return send(res, 200, done);
  }
  if (isAsked('delete')) {
    const done = await blueprints.delete(name, meant);
    if ('why' in done) throw new InputError(done.why);
    news.tell(name);

    return send(res, 200, done);
  }
  if (isAsked('rename-deleted')) {
    const { to, undoes } = asked(renameBody, await readBody(req));
    const done = await blueprints.renameDeleted(name, to, undoes);
    if ('why' in done) throw new InputError(done.why);
    news.tell(name);

    return send(res, 200, done);
  }
  if (isAsked('recover')) {
    const { name: kept, to, undoes } = asked(recoverBody, await readBody(req));
    const back = await blueprints.recover(name, kept, { to, undoes });
    if ('why' in back) {
      if (back.isGone) return sendNone(res, back);
      throw back.isTaken ? new TakenError(back.why) : new InputError(back.why);
    }
    news.tell(name);
    news.tell(back.name);

    return send(res, 200, back);
  }
  if (isAsked('kept', 'GET')) {
    const all = await blueprints.kept(name);
    if ('why' in all) return sendNone(res, all);

    return send(
      res,
      200,
      all.kept.map(({ at, name: kept, parts }): KeptDrawing => ({
        at,
        name: kept,
        parts,
      })),
    );
  }
  const blueprint = await blueprints.find(name);
  if ('why' in blueprint) return sendNone(res, blueprint);
  const { comments, picturesDir, repo, store, storeId } = blueprint;
  /** every page and every `wait` on it reads it again */
  const told = <T>(said: T) => {
    news.tell(name);

    return said;
  };

  if (await routeAddedPicture(comments.pictures, rest, req, res)) return;
  const [ area, id = '', file = '' ] = rest;
  if (req.method === 'GET' && area === 'screens' && file !== '') {
    const theme = themeName.safeParse(file.replace(/\.png$/u, ''));
    const part = (await store.read()).drawn?.get(id);
    const isSent =
      theme.success &&
      part !== undefined &&
      'screen' in part &&
      (await sendFile(
        res,
        pathOf(picturesDir, part.screen, theme.data),
        // its address says when it was taken
        'max-age=31536000, immutable',
      ));
    if (!isSent) send(res, 404, { error: `no picture of ${ id }` });

    return;
  }

  switch (`${ req.method } ${ rest.join('/') }`) {
    case 'GET ': {
      const {
        added,
        broken,
        copied,
        corners,
        drawing,
        drawn,
        given,
        isLast,
        loose,
        placedByDima,
        steps,
        why,
      } = await store.read();

      return send(res, 200, {
        ...(await comments.view({ corners, drawing, drawn })),
        added,
        broken:  [ ...broken ],
        copied,
        drawing,
        given,
        isLast,
        listens: news.listens(name, storeId()),
        loose,
        name,
        parts:   drawn && Object.fromEntries(drawn),
        placedByDima,
        repo,
        storeId: storeId(),
        steps,
        why,
      } satisfies BlueprintView);
    }
    case 'POST edit': {
      const body = await readBody(req);
      const { hold } = asked(endsHold, body);
      const landed = await store.edit(asked(blueprintEdit, body), () =>
        mustBeMeant(blueprint),
      );
      if (hold !== undefined)
        store[ landed.is === 'not now' ? 'holdOn' : 'letGo' ](hold);

      return landed.is === 'not now'
        ? send(res, 503, { ...landed, error: landed.why })
        : send(res, 200, landed);
    }
    case 'POST hold':
      return send(res, 200, {
        isYours: store.hold(asked(holdBody, await readBody(req))),
      });
    case 'GET screens':
      return send(
        res,
        200,
        await screensOn(
          (await store.read()).drawn ?? new Map(),
          designs,
          picturesDir,
        ),
      );
    case 'POST screens/wake': {
      const { id } = asked(wakeBody, await readBody(req));
      const part = (await store.read()).drawn?.get(id);
      // a caller names a part of the drawing, so nothing runs that is not drawn there
      if (!part || !('screen' in part))
        throw new InputError(`${ id } is no screen of ${ name }`);
      const screen = await findScreen(designs.dirOf, part.screen);
      if ('why' in screen) throw new InputError(screen.why);

      return send(res, 200, {
        file: screen.file,
        key:  awake.wake(screen),
      } satisfies AwakeScreen);
    }
    case 'POST screens/in-view': {
      const { ids, theme } = asked(inViewBody, await readBody(req));
      const { drawn } = await store.read();
      await Promise.all(
        ids.map(async (id) => {
          const part = drawn?.get(id);
          if (!part || !('screen' in part)) return;
          const screen = await findScreen(designs.dirOf, part.screen);
          if ('why' in screen) return;
          await pictures.inView(picturesDir, part.screen, {
            screen,
            onNew:  () => news.tell(name),
            origin: `http://${ req.headers.host }`,
            theme,
          });
        }),
      );

      return send(res, 200, { ok: true });
    }
    case 'POST screens/sleep':
      awake.sleep(asked(sleepBody, await readBody(req)).key);

      return send(res, 200, { ok: true });
    case 'POST comments': {
      const { by, writes } = asked(blueprintCommentsBody, await readBody(req));

      const written = await comments.write(by, writes, () =>
        mustBeMeant(blueprint),
      );
      if (written.some((one) => !('why' in one))) blueprint.goesOn();

      return send(res, 200, told(written));
    }
    case 'POST comments/claim': {
      const { by } = asked(claimBody, await readBody(req));

      return send(res, 200, told(await comments.claim(by)));
    }
    case 'POST comments/read': {
      const { by, comments: numbers } = asked(
        readCommentsBody,
        await readBody(req),
      );

      return send(res, 200, told(await comments.read(by, numbers)));
    }
    case 'POST send': {
      const { key = randomUUID() } = asked(sendBody, await readBody(req));
      await comments.send(key);

      return send(res, 200, told({ ok: true }));
    }
    case 'POST handovers': {
      const { by, known } = asked(handoversBody, await readBody(req));
      const handovers = await comments.handovers(by, known);
      // a `wait` asks after each change: told with nothing new it would ask for ever
      if (handovers.fresh.length > 0) news.tell(name);

      return send(res, 200, handovers);
    }
    case 'POST printed': {
      const { by, handover } = asked(printedBody, await readBody(req));
      await comments.printed(by, handover);

      return send(res, 200, { ok: true });
    }
    default:
      return send(res, 404, {
        error: `a blueprint has no ${ req.method } ${ rest.join('/') }`,
      });
  }
};

const sendNone = (
  res: ServerResponse,
  { isGone, why }: { isGone?: true; why: string },
) => {
  if (isGone) throw new GoneError(why);
  send(res, 404, { error: why });
};

interface Rooms {
  awake:      ReturnType<typeof openAwake>;
  blueprints: ReturnType<typeof openBlueprints>;
  designs:    ReturnType<typeof openDesigns>;
  news:       ReturnType<typeof openBlueprintNews>;
  pictures:   ReturnType<typeof openPictures>;
}
