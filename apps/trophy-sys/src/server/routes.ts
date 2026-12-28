import { GAME_UNKNOWN, type Settings } from '../shared/types.ts';
import {
  ADMIN_COOKIE,
  adminConfig,
  clearCookie,
  cookieRead,
  gamesView,
  hiddenFlip,
  loginAttempt,
  npssoSet,
  sessionCookie,
  sessionVerify,
} from './admin.ts';
import { cacheClear, cached } from './cache.ts';
import { newsFetch, newsScan, newsVisible } from './news.ts';
import {
  gameDetailFetch,
  GameUnknownError,
  LIBRARY_SIZE,
  libraryFetch,
  profileFetch,
} from './psn.ts';
import {
  failureCounterMemory,
  hiddenLoad,
  isStateWritable,
  npssoStatusLoad,
  settingsLoad,
  settingsSave,
  shownLoad,
  stateBackend,
} from './state.ts';
import { statsFetch, statsSync } from './stats.ts';

const GAME_PATH = /^\/api\/games\/(?<id>[\w-]+)$/u;

/**
 * Cuts the one shared library and never reaches PSN. Each number used to be a
 * full PSN read of its own, which let a loop of urls spend the owner's quota.
 */
const limitParse = (raw: string | null) => {
  const parsed = Number(raw);

  return raw === null || !Number.isInteger(parsed) || parsed < 1
    ? LIBRARY_SIZE
    : parsed;
};

export interface RouteResult {
  body:     unknown;
  /** Extra response headers, lower-cased. Most routes need none. */
  headers?: Record<string, string>;
  status:   number;
}

/**
 * The parts of the request the admin routes need beyond the path: the cookie
 * and host headers, and the parsed JSON body.
 */
export interface RouteRequest {
  body:    unknown;
  headers: Record<string, string | undefined>;
}

const UNWRITABLE = {
  body:   { error: 'no KV store linked — admin settings cannot persist here' },
  status: 501,
};

/**
 * The error boundary's report. Logged, never stored: the function log is where
 * a production render error becomes visible, and nothing here earns a KV key.
 * The route is public, so every field is clipped — the body is attacker-shaped.
 */
const clientErrorLog = async (body: unknown) => {
  // Capped, because the route is public: a loop of posts would otherwise fill
  // the function log. Per instance and in memory — a log is not worth KV.
  if ((await clientErrors.add()).count > CLIENT_ERRORS_PER_MINUTE) return;

  const fields: Record<string, unknown> =
    typeof body === 'object' && body !== null ? { ...body } : {};

  console.error('client render error', {
    message: clip(fields.message, 500),
    path:    clip(fields.path, 200),
    stack:   clip(fields.stack, 4000),
  });
};

const CLIENT_ERRORS_PER_MINUTE = 20;
const clientErrors = failureCounterMemory(60_000);

const clip = (value: unknown, max: number) =>
  typeof value === 'string' ? value.slice(0, max) : null;

/** Null when the admin is unconfigured — never a reason to grant access. */
const adminAuthed = (request: RouteRequest) => {
  const config = adminConfig();
  if (!config) return null;

  return sessionVerify(
    config,
    cookieRead(request.headers.cookie, ADMIN_COOKIE),
  );
};

export const routeResolve = async (
  url: URL,
  method: string,
  request: RouteRequest = { body: null, headers: {} },
): Promise<RouteResult> => {
  const path = url.pathname;
  const ok = (body: unknown) => ({ body, status: 200 });

  if (path.startsWith('/api/admin/')) {
    const config = adminConfig();
    if (!config)
      return { body: { error: 'admin is not configured' }, status: 503 };

    const host = request.headers.host ?? '';
    const body = (request.body ?? {}) as Record<string, unknown>;
    const authed = sessionVerify(
      config,
      cookieRead(request.headers.cookie, ADMIN_COOKIE),
    );

    if (path === '/api/admin/session') return ok({ authed });

    if (path === '/api/admin/login' && method === 'POST') {
      const attempt = await loginAttempt(config, body.email, body.password);

      if (attempt.kind === 'locked')
        return {
          body: {
            error: `too many attempts — try again in ${ attempt.retryAfterSeconds }s`,
          },
          headers: { 'retry-after': String(attempt.retryAfterSeconds) },
          status:  429,
        };

      if (attempt.kind === 'rejected')
        return { body: { error: 'bad credentials' }, status: 401 };

      return {
        body:    { ok: true },
        headers: { 'set-cookie': sessionCookie(config, host) },
        status:  200,
      };
    }

    if (path === '/api/admin/logout' && method === 'POST')
      return {
        body:    { ok: true },
        headers: { 'set-cookie': clearCookie(host) },
        status:  200,
      };

    if (!authed) return { body: { error: 'not signed in' }, status: 401 };

    if (path === '/api/admin/token' && method === 'GET')
      return ok(await npssoStatusLoad());

    // Both lists, because either one alone misreads: `hidden` without `shown`
    // says nothing about what the auto-hide rule is doing.
    if (path === '/api/admin/hidden' && method === 'GET')
      return ok({ hidden: await hiddenLoad(), shown: await shownLoad() });

    if (path === '/api/admin/hidden' && method === 'POST') {
      if (!isStateWritable) return UNWRITABLE;

      const lists = await hiddenFlip(body.ids, body.hide);
      if (!lists)
        return {
          body:   { error: 'ids must be an array of strings, hide a boolean' },
          status: 400,
        };

      return ok(lists);
    }

    if (path === '/api/admin/settings' && method === 'POST') {
      if (!isStateWritable) return UNWRITABLE;

      if (typeof body.effortHideUntouched !== 'boolean')
        return {
          body:   { error: 'effortHideUntouched must be a boolean' },
          status: 400,
        };

      const settings: Settings = {
        effortHideUntouched: body.effortHideUntouched,
      };
      await settingsSave(settings);

      return ok(settings);
    }

    if (path === '/api/admin/npsso' && method === 'POST') {
      if (!isStateWritable) return UNWRITABLE;

      if (!(await npssoSet(body.npsso)))
        return {
          body:   { error: 'npsso must be a 64-character token' },
          status: 400,
        };

      cacheClear();

      return ok({ ok: true });
    }

    return { body: { error: 'not found' }, status: 404 };
  }

  if (path === '/api/health') return ok({ ok: true, stateBackend });
  if (path === '/api/client-error' && method === 'POST') {
    await clientErrorLog(request.body);

    return ok({ ok: true });
  }
  // Read without the cookie: the charts need these, and nothing here is a
  // secret — the write side is what the admin session guards.
  if (path === '/api/settings') return ok(await settingsLoad());

  if (path === '/api/profile') return ok(await cached('profile', profileFetch));
  // Only the scan is memoised: a flip of the hidden list shows on the next read.
  if (path === '/api/news')
    return ok(
      await newsVisible(
        await cached('news', () => newsScan({ commit: false })),
      ),
    );

  if (path === '/api/games') {
    const limit = limitParse(url.searchParams.get('limit'));

    // ⚠️ `all=1` is the admin's view — every title plus the `hidden` flag — and
    // it was reachable without a cookie, so the whole hide feature came undone
    // by appending a query string. Unauthenticated callers get the filtered
    // list rather than a 401: refusing would confirm the parameter exists.
    const all =
      url.searchParams.get('all') === '1' && adminAuthed(request) === true;

    const { games, readAt } = await gamesView(limit, all);

    // How old the list is: with PSN down it is the last whole one stored.
    return {
      body:    games,
      headers: { 'x-library-read-at': readAt },
      status:  200,
    };
  }

  if (path === '/api/stats') {
    // The archive refreshes itself on read, and `x-archive-refresh` says which
    // way it went — the one thing about this route that cannot be established
    // without a live deploy. See `ArchiveRefresh`.
    const read = await statsFetch();

    return {
      body:    read.archive,
      headers: { 'x-archive-refresh': read.refresh },
      status:  200,
    };
  }

  const isOwnerWrite =
    method === 'POST' &&
    (path === '/api/stats/sync' || path === '/api/snapshot');
  if (isOwnerWrite && adminAuthed(request) !== true)
    return { body: { error: 'not signed in' }, status: 401 };

  if (path === '/api/stats/sync' && method === 'POST') {
    if (!isStateWritable) {
      return {
        body: {
          error: 'no KV store linked — the trophy archive cannot persist here',
        },
        status: 501,
      };
    }

    cacheClear();

    return ok(await statsSync());
  }

  if (path === '/api/snapshot' && method === 'POST') {
    if (!isStateWritable) {
      return {
        body: {
          error: 'no KV store linked — the baseline cannot persist here',
        },
        status: 501,
      };
    }

    cacheClear();

    return ok(await newsFetch({ commit: true }));
  }

  if (path.startsWith('/api/games/')) {
    const unknown = { body: { error: GAME_UNKNOWN }, status: 404 };
    const gameId = path.match(GAME_PATH)?.groups?.id;
    if (!gameId) return unknown;

    try {
      const { readAt } = await libraryFetch();

      return ok(
        await cached(`game:${ gameId }:${ readAt }`, () => gameDetailFetch(gameId)),
      );
    } catch (cause) {
      if (cause instanceof GameUnknownError) return unknown;
      throw cause;
    }
  }

  return { body: { error: 'not found' }, status: 404 };
};
