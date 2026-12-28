import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { BlueprintPart, ScreenOnBlueprint } from '../../wire/index.ts';
import {
  findScreen,
  goneSince,
  lockOf,
  picturesOf,
  pictureStage,
  withOurLine,
} from '../awake/index.ts';
import type { FoundScreen, openAwake } from '../awake/index.ts';
import type { openDesigns } from './designs.ts';
import { decoded } from './guards.ts';
import { send, sendFile } from './respond.ts';

/** each screen part of a drawing: the screen it means, or why there is none */
export const screensOn = async (
  parts: ReadonlyMap<string, BlueprintPart>,
  designs: Designs,
  picturesDir: string,
): Promise<Record<string, ScreenOnBlueprint>> =>
  Object.fromEntries(
    await Promise.all(
      [ ...parts ].flatMap(([ id, part ]) =>
        'screen' in part
          ? [
              Promise.all([
                findScreen(designs.dirOf, part.screen),
                picturesOf(picturesDir, part.screen),
              ]).then(async ([ found, pictures ]) => {
                // one with no picture was never seen here, so it is not gone
                const isSeen = Object.keys(pictures).length > 0;
                const since =
                  isSeen &&
                  (await goneSince(picturesDir, part.screen, 'why' in found));

                return [
                  id,
                  {
                    ...('why' in found
                      ? { ...found, ...(since ? { since } : {}) }
                      : shownOf(found)),
                    pictures,
                  },
                ];
              }),
            ]
          : [],
      ),
    ),
  );

/** where a disk path is no page's business */
const shownOf = ({ file, h, design, title, w }: FoundScreen) => ({
  file,
  h,
  design,
  title,
  w,
});

/** a file of a screen that is awake, `/awake/<key>/<file>` */
export const sendAwake = async (
  awake: ReturnType<typeof openAwake>,
  runtime: string,
  [ key = '', ...path ]: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  const { host = '' } = req.headers;
  const lock = lockOf(host, `/awake/${ key }/`, runtime);
  const dest = req.headers[ 'sec-fetch-dest' ];
  const screen = awake.screenOf(key);
  if (path.join('') === '' && screen) {
    const { headers, html } = pictureStage(host, key, screen);
    res.writeHead(200, {
      ...headers,
      'cache-control': 'no-store',
      'content-type':  'text/html; charset=utf-8',
    });
    res.end(html);

    return;
  }
  // in a tab of its own nothing would stop it from leading that tab away; in a frame the page round it does
  if (dest === 'document')
    return send(res, 403, {
      error: 'a screen on a blueprint opens only there',
    });
  const file = awake.fileOf(key, decoded(path.join('/')));
  if (file !== undefined) {
    if (dest === 'iframe' && file.endsWith('.html')) {
      const html = await readFile(file, 'utf8').catch(() => undefined);
      if (html !== undefined) {
        res.writeHead(200, {
          ...lock,
          'cache-control': 'no-store',
          'content-type':  'text/html; charset=utf-8',
        });
        res.end(withOurLine(html, host));

        return;
      }
    } else if (await sendFile(res, file, 'no-store', lock)) return;
  }
  send(res, 404, { error: 'no such file of a screen that is awake' });
};

type Designs = ReturnType<typeof openDesigns>;
