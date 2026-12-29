import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { z } from 'zod';

import { inOurNames } from '../../wire/index.ts';
import { GoneError, TakenError } from '../errors.ts';
import { BrokenFileError, InputError } from '../store/index.ts';

const types: Record<string, string> = {
  '.css':   'text/css',
  '.html':  'text/html; charset=utf-8',
  '.js':    'text/javascript',
  '.json':  'application/json',
  '.png':   'image/png',
  '.svg':   'image/svg+xml',
  '.webp':  'image/webp',
  '.woff2': 'font/woff2',
};

/** read once, whoever asks again */
export const readBody = (req: IncomingMessage): Promise<unknown> => {
  const reading = bodies.get(req) ?? bodyOf(req);
  bodies.set(req, reading);

  return reading;
};
const bodies = new WeakMap<IncomingMessage, Promise<unknown>>();
const bodyOf = async (req: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];

  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    // a page of the build before may still be open
    return JSON.parse(inOurNames(Buffer.concat(chunks).toString('utf8')));
  } catch (error) {
    throw new InputError('the body is not json', { cause: error });
  }
};

/** the body as its shape says, or what is wrong with it */
export const asked = <Body>(shape: z.ZodType<Body>, body: unknown): Body => {
  const { data, error } = shape.safeParse(body);
  if (error) throw new InputError(errorText(error));

  return data;
};

export const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': types[ '.json' ] });
  res.end(JSON.stringify(body));
};

/** a file as it is now; undefined when it is not there */
export const sendFile = async (
  res: ServerResponse,
  file: string,
  cache: string,
  headers: Record<string, string> = {},
) => {
  const body = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return undefined;
    throw error;
  });
  if (!body) return false;
  res.writeHead(200, {
    ...headers,
    'cache-control': cache,
    'content-type':  types[ extname(file) ] ?? 'application/octet-stream',
  });
  res.end(body);

  return true;
};

/** a mistake in the request is a 400, a file nobody can read right now a 503, a bug a 500 */
export const sendError = (
  res: ServerResponse,
  error: unknown,
  method: string | undefined,
) => {
  if (res.headersSent) res.end();
  else
    send(res, statusOf(error, method), {
      error: errorText(error),
      ...(error instanceof TakenError ? { isTaken: true } : {}),
    });
};

const statusOf = (error: unknown, method: string | undefined) => {
  if (error instanceof InputError) return 400;
  if (error instanceof GoneError) return method === 'GET' ? 404 : 410;

  // a body is checked before it gets here, so a wrong shape is a file's
  return error instanceof BrokenFileError || error instanceof z.ZodError
    ? 503
    : 500;
};

const errorText = (error: unknown) => {
  if (error instanceof z.ZodError)
    return error.issues
      .map((issue) => `${ issue.path.join('.') || 'file' }: ${ issue.message }`)
      .join('; ');

  return error instanceof Error ? error.message : String(error);
};
