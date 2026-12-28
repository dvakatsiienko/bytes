import type { IncomingMessage } from 'node:http';
import { resolve, sep } from 'node:path';

import { InputError } from '../store/index.ts';

/** another site can point its own name at this mac, and the browser then calls it same-origin: the name gives it away */
const OWN_HOST = /^(?:127\.0\.0\.1|(?:screens\.)?localhost|\[::1\])(?::\d+)?$/u;

/** the same server by another name: to the browser a page there is another site, with nothing of vellum's */
export const isTabHost = (host = '') => host.startsWith(TAB);
export const tabHostOf = (host: string) =>
  isTabHost(host) ? host : `${ TAB }localhost${ /:\d+$/u.exec(host)?.[ 0 ] ?? '' }`;
const TAB = 'screens.';

const ADDED_PICTURE =
  /^\/api\/(?:designs|blueprints)\/[^/?]+\/pictures\/[^/?]+$/u;

/**
 * Any web page can send a request to localhost. A browser always sends Origin
 * on a cross-site write, so only this server's own page (or a tool with no
 * Origin) gets through; requiring json on top closes the no-Origin form posts.
 */
export const isTrustedRequest = (
  req: Pick<IncomingMessage, 'headers' | 'method' | 'url'>,
) => {
  const { origin, host } = req.headers;
  if (!OWN_HOST.test(host ?? '')) return false;
  // vellum has none; one of a screen's in a tab would see the address, and so the seal, of every other screen in a tab
  if (req.headers[ 'service-worker' ] !== undefined) return false;
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  if (isTabHost(host)) return false;
  if (origin !== undefined && origin !== `http://${ host }`) return false;
  const type = req.headers[ 'content-type' ] ?? '';
  // a picture dima added comes as itself, from the page alone
  if (req.method === 'PUT')
    return (
      origin !== undefined &&
      type.startsWith('image/') &&
      ADDED_PICTURE.test(req.url ?? '')
    );

  return type.startsWith('application/json');
};

/**
 * A screen can lead its frame to another address of vellum, and call it. It has
 * no origin, and the browser says so; a tool says nothing, a typed address says `none`.
 */
export const isAskedFromElsewhere = ({
  headers,
}: Pick<IncomingMessage, 'headers'>) =>
  ![ undefined, 'none', 'same-origin' ].includes(
    headers[ 'sec-fetch-site' ] as string | undefined,
  );

/** one part of a request path, as text */
export const decoded = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch (error) {
    throw new InputError(`${ part } is no path`, { cause: error });
  }
};

/** a request path inside a folder, or null for anything that climbs out */
export const pathInside = (dir: string, urlPath: string) => {
  const file = resolve(dir, `.${ sep }${ decoded(urlPath) }`);

  return file.startsWith(`${ dir }${ sep }`) ? file : null;
};
