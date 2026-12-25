import { createHmac, timingSafeEqual } from 'node:crypto';

import type { Game } from '../shared/types.ts';
import { isNonGame } from '../shared/types.ts';
import { sessionReset } from './auth.ts';
import { errorLog } from './error-log.ts';
import { libraryFetch } from './psn.ts';
import {
  type FailureCounter,
  hiddenLoad,
  hiddenSave,
  loginFailuresCreate,
  npssoSave,
  refreshGrantClear,
  shownLoad,
  shownSave,
} from './state.ts';

export const ADMIN_COOKIE = 'sys_admin';

/** 30 days, the cookie's Max-Age and the signed expiry both. */
const SESSION_MS = 2_592_000_000;

const NPSSO_LENGTH = 64;

const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::|$)/u;

interface AdminConfig {
  email:    string;
  password: string;
  secret:   string;
}

/**
 * Null is the only "unconfigured" answer, and every admin route turns it into a
 * 503. There is deliberately no fallback: a deploy missing one of these vars
 * must be shut, never open.
 */
export const adminConfig = (): AdminConfig | null => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SECRET;
  if (!(email && password && secret)) return null;

  return { email, password, secret };
};

/**
 * Both sides are hashed first so the compare is over two 32-byte buffers —
 * `timingSafeEqual` throws on a length mismatch, and the length of the secret
 * is itself something worth not leaking.
 */
const digest = (secret: string, value: string) =>
  createHmac('sha256', secret).update(value).digest();

const equals = (a: Buffer, b: Buffer) =>
  a.length === b.length && timingSafeEqual(a, b);

const sign = (secret: string, expiresAt: number) =>
  digest(secret, String(expiresAt)).toString('hex');

export const cookieRead = (header: string | undefined, name: string) =>
  header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ name }=`))
    ?.slice(name.length + 1) ?? null;

/**
 * `Secure` is dropped on localhost only — a browser refuses to store a secure
 * cookie over plain http, so keeping it always would make dev sign-in silently
 * fail. Everything else is fixed.
 */
const cookieSet = (value: string, maxAge: number, host: string) => {
  const local = LOCAL_HOST.test(host);

  return [
    `${ ADMIN_COOKIE }=${ value }`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${ maxAge }`,
    ...(local ? [] : [ 'Secure' ]),
  ].join('; ');
};

export const sessionCookie = (config: AdminConfig, host: string) => {
  const expiresAt = Date.now() + SESSION_MS;

  return cookieSet(
    `${ expiresAt }.${ sign(config.secret, expiresAt) }`,
    SESSION_MS / 1000,
    host,
  );
};

export const clearCookie = (host: string) => cookieSet('', 0, host);

export const sessionVerify = (
  config: AdminConfig,
  cookie: string | null,
): boolean => {
  const [ rawExpiry, signature ] = cookie?.split('.') ?? [];
  const expiresAt = Number(rawExpiry);
  if (!(signature && Number.isFinite(expiresAt)) || expiresAt <= Date.now())
    return false;

  return equals(
    Buffer.from(sign(config.secret, expiresAt), 'hex'),
    Buffer.from(signature, 'hex'),
  );
};

export const credentialsMatch = (
  config: AdminConfig,
  email: unknown,
  password: unknown,
) =>
  typeof email === 'string' &&
  typeof password === 'string' &&
  equals(
    digest(config.secret, config.email.toLowerCase()),
    digest(config.secret, email.trim().toLowerCase()),
  ) &&
  equals(
    digest(config.secret, config.password),
    digest(config.secret, password),
  );

/**
 * How many wrong passwords are free before the cooldown starts, and how long it
 * lasts: a flat minute. A doubling ladder used to live here, and it was the
 * mechanism by which a slow trickle of wrong guesses escalated the OWNER's own
 * wait — so failures reset when a window expires and every cooldown is equal.
 */
const LOGIN_FAILURE_LIMIT = 5;
const LOCKOUT_MS = 60_000;

/**
 * One counter for the whole deployment, not one per IP: this deployment has
 * exactly one legitimate user, so a global count is the complete truth, while
 * an IP key is attacker-chosen — `x-forwarded-for` is a request header, so
 * per-IP buckets hand out a free quota reset per forged value.
 *
 * It lives in KV (`loginFailuresCreate`), shared by every instance: the
 * in-process counter it replaced reset on every cold start and was not shared
 * across concurrent instances, so a spread-out burst could outrun it.
 */
const loginFailures = loginFailuresCreate(LOCKOUT_MS);

export type LoginResult =
  | { kind: 'locked'; retryAfterSeconds: number }
  | { kind: 'ok' }
  | { kind: 'rejected' };

/**
 * The whole login decision: compare first, then throttle.
 *
 * ⚠️ The order is the security property, not a style choice. Checking the
 * lockout first turned this console into a denial-of-service on its own owner:
 * a wrong password every few minutes kept the gate locked, the correct password
 * was refused while it was, and the NPSSO recovery page is exactly what a
 * locked-out owner needs. A correct password is not a guess, so it is always
 * honoured — an attacker holding it has already won, and throttling them buys
 * nothing. What the cooldown throttles is guessing, which is all it ever did.
 *
 * The window is fixed from its first failure and never extended, so hammering
 * cannot push the owner's wait out, and a slow trickle of guesses never climbs
 * a ladder — each window starts from zero.
 */
export const loginAttempt = async (
  config: AdminConfig,
  email: unknown,
  password: unknown,
  failures: FailureCounter = loginFailures,
): Promise<LoginResult> => {
  if (credentialsMatch(config, email, password)) {
    // A store hiccup must not refuse the one password that is right.
    await failures
      .clear()
      .catch((cause: unknown) => errorLog('login failures not cleared', cause));

    return { kind: 'ok' };
  }

  const window = await failures.add();
  if (window.count < LOGIN_FAILURE_LIMIT) return { kind: 'rejected' };

  // Answered on the failure that trips it, not the one after — being told to
  // wait is more use than a sixth "bad credentials".
  return {
    kind:              'locked',
    retryAfterSeconds: Math.max(1, Math.ceil(window.leftMs / 1000)),
  };
};

const stringList = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((id) => typeof id === 'string')
    ? [ ...new Set(value) ]
    : null;

/** The body carries the complete new set — a replace, never a merge. */
/**
 * Whether a title is hidden right now. Both stores hold only *deviations* from
 * the auto-hide rule — `hidden` the ids it would show, `shown` the ids it would
 * hide — so a soundtrack bought tomorrow is hidden with nothing written for it,
 * and a title unhidden today stays unhidden through every later sync.
 */
const hiddenIs = (game: Game, hidden: Set<string>, shown: Set<string>) =>
  isNonGame(game.name, game.productId)
    ? !shown.has(game.id)
    : hidden.has(game.id);

/**
 * The body says what to do — hide or show these ids — rather than carrying a
 * finished set. With a rule in play a set no longer expresses intent: leaving a
 * rule-hidden id out of it is indistinguishable from asking to show it.
 */
export const hiddenFlip = async (rawIds: unknown, hide: unknown) => {
  const ids = stringList(rawIds);
  if (!ids || typeof hide !== 'boolean') return null;

  // The library first and the lists last, right before they are written back.
  // Read beside the library they waited out a whole PSN read, and a flip saved
  // in that time was overwritten by this one.
  const { games } = await libraryFetch();
  const [ hidden, shown ] = await Promise.all([ hiddenLoad(), shownLoad() ]);

  const ruled = new Set(
    games
      .filter((game) => isNonGame(game.name, game.productId))
      .map((game) => game.id),
  );
  const nextHidden = new Set(hidden);
  const nextShown = new Set(shown);

  for (const id of ids) {
    // Each id is recorded in exactly one list: the one that holds deviations
    // for its kind. Writing to both would let them contradict each other.
    if (ruled.has(id)) {
      if (hide) nextShown.delete(id);
      else nextShown.add(id);
    } else if (hide) nextHidden.add(id);
    else nextHidden.delete(id);
  }

  await Promise.all([ hiddenSave([ ...nextHidden ]), shownSave([ ...nextShown ]) ]);

  return { hidden: [ ...nextHidden ], shown: [ ...nextShown ] };
};

/**
 * PSN's NPSSO is a fixed 64-char token. Storing a shorter paste would only
 * surface as an auth failure on the next PSN call, long after the page said ok.
 */
export const npssoSet = async (value: unknown) => {
  if (typeof value !== 'string' || value.trim().length !== NPSSO_LENGTH)
    return false;

  await npssoSave(value.trim());

  // The in-memory PSN session was minted from the old token; keeping it would
  // hide whether the new one works until the access token expires. The stored
  // refresh grant is the same problem with a ten-day fuse — it was bought by the
  // token being replaced, and it would keep the paste from proving anything.
  //
  // ⚠️ The clear goes first, and the order is load-bearing. `sessionReset` bumps
  // its epoch synchronously while the clear yields on a real KV round-trip, so
  // resetting first opens a window: a request entering it captures the already
  // bumped epoch, reads the not-yet-cleared grant, refreshes it successfully —
  // PSN does not rotate the token — and writes it back over the key the clear is
  // in the middle of nulling. The paste then changes nothing for ten days.
  // Clearing first closes both directions: work that started earlier is caught
  // by the bump that follows it, and work that starts later reads an empty store
  // and mints from the token just pasted. 📌 Zero-width on the file backend,
  // whose write is synchronous — this one only bites on KV, so only production.
  //
  // 📌 `finally`, because the reset must not be skipped when the clear throws.
  // The route still answers 500 and the owner retries, which is right — the
  // paste genuinely has not taken effect.
  try {
    await refreshGrantClear();
  } finally {
    sessionReset();
  }

  return true;
};

/**
 * `all` is what the admin screen reads: every game, each flagged. The default
 * is the public library with the hidden ones gone.
 */
export const gamesView = async (limit: number, all: boolean) => {
  const [ library, hidden, shown ] = await Promise.all([
    // The unfiltered library, shared with `gameDetailFetch` so a deep link to a
    // hidden game still resolves from the same fetch.
    libraryFetch(),
    // Read every time, never memoised: a flip shows on the next read, on every
    // instance.
    hiddenLoad(),
    shownLoad(),
  ]);
  const games = library.games.slice(0, limit);
  const hiddenIds = new Set(hidden);
  const shownIds = new Set(shown);

  return {
    games: all
      ? games.map((game): Game => ({
          ...game,
          hidden: hiddenIs(game, hiddenIds, shownIds),
        }))
      : games.filter((game) => !hiddenIs(game, hiddenIds, shownIds)),
    readAt: library.readAt,
  };
};
