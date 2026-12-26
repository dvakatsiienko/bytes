import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import {
  canvasCommentsBody,
  canvasEdit,
  claimBody,
  endsHold,
  giveBackBody,
  handoversBody,
  holdBody,
  inViewBody,
  joinBody,
  newCanvasBody,
  printedBody,
  readCommentsBody,
  sendBody,
  sleepBody,
  themeName,
  wakeBody,
} from '../../wire/index.ts';
import type { AwakeBoard, CanvasView, KeptDrawing } from '../../wire/index.ts';
import { findBoard, pathOf } from '../awake/index.ts';
import type { openAwake, openPictures } from '../awake/index.ts';
import type { openCanvases } from '../canvas/index.ts';
import { InputError } from '../store/index.ts';
import { routeAddedPicture } from './added-picture.ts';
import { boardsOn } from './awake-api.ts';
import type { openCanvasNews } from './canvas-news.ts';
import type { openJobs } from './jobs.ts';
import { asked, readBody, send, sendFile } from './respond.ts';

/** what can be asked of the canvases; `path` is what follows `/api/canvases`. The page and the command edit by the same call */
export const routeCanvas = async (
  { awake, canvases, jobs, news, pictures }: Rooms,
  [ name = '', ...rest ]: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  if (name === '') {
    if (req.method === 'GET') return send(res, 200, canvases.list());
    const body = asked(newCanvasBody, await readBody(req));
    const made = await canvases.create(body.name, body.repo, body.draw);
    if ('why' in made) throw new InputError(made.why);

    return send(res, 200, {
      ids:  Object.fromEntries(made.ids ?? []),
      name: made.name,
      repo: made.repo,
    });
  }
  // git may move the drawing while the words are on their way, and they go where it is then
  if (req.method === 'POST') await readBody(req);
  const canvas = await canvases.find(name);
  if ('why' in canvas) return send(res, 404, { error: canvas.why });
  const { comments, picturesDir, repo, store } = canvas;
  /** every page and every `wait` on it reads it again */
  const told = <T>(said: T) => {
    news.tell(name);

    return said;
  };

  if (await routeAddedPicture(comments.pictures, rest, req, res)) return;
  const [ area, id = '', file = '' ] = rest;
  if (req.method === 'GET' && area === 'boards' && file !== '') {
    const theme = themeName.safeParse(file.replace(/\.png$/u, ''));
    const part = (await store.read()).drawn?.get(id);
    const isSent =
      theme.success &&
      part !== undefined &&
      'board' in part &&
      (await sendFile(
        res,
        pathOf(picturesDir, part.board, theme.data),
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
        listens: news.listens(name),
        loose,
        name,
        parts:   drawn && Object.fromEntries(drawn),
        placedByDima,
        repo,
        steps,
        why,
      } satisfies CanvasView);
    }
    case 'POST edit': {
      const body = await readBody(req);
      const { hold } = asked(endsHold, body);
      const landed = await store.edit(asked(canvasEdit, body));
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
    case 'GET boards':
      return send(
        res,
        200,
        await boardsOn(
          (await store.read()).drawn ?? new Map(),
          jobs,
          picturesDir,
        ),
      );
    case 'POST boards/wake': {
      const { id } = asked(wakeBody, await readBody(req));
      const part = (await store.read()).drawn?.get(id);
      // a caller names a part of the drawing, so nothing runs that is not drawn there
      if (!part || !('board' in part))
        throw new InputError(`${ id } is no board of ${ name }`);
      const board = await findBoard(jobs.dirOf, part.board);
      if ('why' in board) throw new InputError(board.why);

      return send(res, 200, {
        file: board.file,
        key:  awake.wake(board),
      } satisfies AwakeBoard);
    }
    case 'POST boards/in-view': {
      const { ids, theme } = asked(inViewBody, await readBody(req));
      const { drawn } = await store.read();
      await Promise.all(
        ids.map(async (id) => {
          const part = drawn?.get(id);
          if (!part || !('board' in part)) return;
          const board = await findBoard(jobs.dirOf, part.board);
          if ('why' in board) return;
          await pictures.inView(picturesDir, part.board, {
            board,
            onNew:  () => news.tell(name),
            origin: `http://${ req.headers.host }`,
            theme,
          });
        }),
      );

      return send(res, 200, { ok: true });
    }
    case 'POST boards/sleep':
      awake.sleep(asked(sleepBody, await readBody(req)).key);

      return send(res, 200, { ok: true });
    case 'GET kept':
      return send(
        res,
        200,
        (await store.versions()).map(
          ({ at, name: kept, parts }): KeptDrawing => ({
            at,
            name: kept,
            parts,
          }),
        ),
      );
    case 'GET lost':
      return send(res, 200, await canvases.lostFor(canvas));
    case 'POST join': {
      const joined = await canvases.joinTo(
        canvas,
        asked(joinBody, await readBody(req)).was,
      );
      if ('why' in joined) throw new InputError(joined.why);

      return send(res, 200, told(joined));
    }
    case 'POST give-back': {
      const back = await store.giveBack(
        asked(giveBackBody, await readBody(req)).name,
      );
      if ('refused' in back) throw new InputError(back.refused);

      return send(res, 200, back);
    }
    case 'POST comments': {
      const { by, writes } = asked(canvasCommentsBody, await readBody(req));

      return send(res, 200, told(await comments.write(by, writes)));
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
        error: `a canvas has no ${ req.method } ${ rest.join('/') }`,
      });
  }
};

interface Rooms {
  awake:    ReturnType<typeof openAwake>;
  canvases: ReturnType<typeof openCanvases>;
  jobs:     ReturnType<typeof openJobs>;
  news:     ReturnType<typeof openCanvasNews>;
  pictures: ReturnType<typeof openPictures>;
}
