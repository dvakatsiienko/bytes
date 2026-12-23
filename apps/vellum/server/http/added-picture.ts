import type { IncomingMessage, ServerResponse } from 'node:http';

import { MOST_BYTES } from '../../wire/index.ts';
import type { CommentPictures } from '../comments/index.ts';
import { InputError } from '../store/index.ts';
import { send } from './respond.ts';

/** a picture dima added to his words, on its way in and out; true when that is what was asked */
export const routeAddedPicture = async (
  pictures: CommentPictures,
  [ area, name = '', ...rest ]: readonly string[],
  req: IncomingMessage,
  res: ServerResponse,
) => {
  if (area !== 'pictures' || rest.length > 0) return false;
  if (req.method === 'PUT') {
    await pictures.save(name, await readBytes(req));
    send(res, 200, { ok: true });

    return true;
  }
  if (req.method !== 'GET') return false;
  const found = await pictures.read(name);
  if (found) {
    res.writeHead(200, {
      'cache-control':          'private, max-age=31536000, immutable',
      'content-type':           `image/${ found.kind }`,
      // the browser takes it for that kind alone, whatever else the bytes hold
      'x-content-type-options': 'nosniff',
    });
    res.end(found.bytes);
  } else send(res, 404, { error: `no picture ${ name }` });

  return true;
};

/** one too large is read to its end and kept nowhere: cut off in the middle, the page would hear no answer and send it for ever */
const readBytes = async (req: IncomingMessage) => {
  let size = 0;
  let chunks: Buffer[] = [];

  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MOST_BYTES) chunks = [];
    else chunks.push(chunk as Buffer);
  }
  if (size > MOST_BYTES) throw new InputError('a picture holds up to 20 MB');

  return Buffer.concat(chunks);
};
