import type { IncomingMessage, ServerResponse } from 'node:http';

import { canvasEdit, giveBackBody, newCanvasBody } from '../../wire/index.ts';
import type { CanvasView, KeptDrawing } from '../../wire/index.ts';
import type { openCanvases } from '../canvas/index.ts';
import { InputError } from '../store/index.ts';
import { asked, readBody, send } from './respond.ts';

/** what can be asked of the canvases; `path` is what follows `/api/canvases`. The page and the command edit by the same call */
export const routeCanvas = async (
  canvases: ReturnType<typeof openCanvases>,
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
  const canvas = await canvases.find(name);
  if ('why' in canvas) return send(res, 404, { error: canvas.why });
  const { repo, store } = canvas;

  switch (`${ req.method } ${ rest.join('/') }`) {
    case 'GET ': {
      const { broken, drawn, isLast, loose, why } = await store.read();

      return send(res, 200, {
        broken: [ ...broken ],
        isLast,
        loose,
        name,
        parts:  drawn && Object.fromEntries(drawn),
        repo,
        why,
      } satisfies CanvasView);
    }
    case 'POST edit':
      return send(
        res,
        200,
        await store.edit(asked(canvasEdit, await readBody(req))),
      );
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
    case 'POST give-back': {
      const back = await store.giveBack(
        asked(giveBackBody, await readBody(req)).name,
      );
      if ('refused' in back) throw new InputError(back.refused);

      return send(res, 200, back);
    }
    default:
      return send(res, 404, {
        error: `a canvas has no ${ req.method } ${ rest.join('/') }`,
      });
  }
};
