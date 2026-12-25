import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { NPSSO_INVALID } from '../shared/types.ts';

const store = vi.hoisted(() => ({
  dead:  'D'.repeat(64),
  grant: null as null | {
    expiresIn:       number;
    mintedAt:        number;
    mintedExpiresIn: number;
    refreshedAt:     number;
    token:           string;
  },
  live:        'L'.repeat(64),
  npsso:       '',
  /** Seconds PSN says the stored grant has left when it is refreshed. */
  refreshLeft: 0,
  writeSafe:   false,
}));

vi.mock('psn-api', () => ({
  exchangeAccessCodeForAuthTokens: vi.fn(() =>
    Promise.resolve({
      accessToken:           'access',
      expiresIn:             3600,
      refreshToken:          'refresh',
      refreshTokenExpiresIn: 863_999,
    }),
  ),
  exchangeNpssoForAccessCode: vi.fn((npsso: string) =>
    npsso === store.live
      ? Promise.resolve('access-code')
      : Promise.reject(
          new Error(
            'There was a problem retrieving your PSN access code. Is your NPSSO code valid?',
          ),
        ),
  ),
  exchangeRefreshTokenForAuthTokens: vi.fn(() =>
    Promise.resolve(
      store.grant
        ? {
            accessToken:           'refreshed',
            expiresIn:             3600,
            refreshToken:          store.grant.token,
            refreshTokenExpiresIn: store.refreshLeft,
          }
        : {},
    ),
  ),
}));

vi.mock('./state.ts', () => ({
  get isAutoWriteSafe() {
    return store.writeSafe;
  },
  npssoDeathRecord:        vi.fn(async () => undefined),
  npssoLoad:               () => Promise.resolve(store.npsso),
  refreshGrantDeathRecord: vi.fn(async () => undefined),
  refreshGrantLoad:        () => Promise.resolve(store.grant),
  refreshGrantSave:        vi.fn(),
}));

const { authGet, psnCall, sessionReset } = await import('./auth.ts');
const { exchangeNpssoForAccessCode, exchangeRefreshTokenForAuthTokens } =
  await import('psn-api');
const { npssoDeathRecord, refreshGrantDeathRecord, refreshGrantSave } =
  await import('./state.ts');

const DAY_S = 86_400;

/** A stored grant minted `age` days ago, with `left` days PSN still claims. */
const grantStore = (age: number, left: number) => {
  store.grant = {
    expiresIn:       left * DAY_S,
    mintedAt:        Date.now() - age * DAY_S * 1000,
    mintedExpiresIn: 863_999,
    refreshedAt:     Date.now(),
    token:           'old-grant',
  };
  store.refreshLeft = left * DAY_S;
};

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  sessionReset();
  vi.mocked(npssoDeathRecord).mockClear();
  vi.mocked(refreshGrantSave).mockClear();
  vi.mocked(exchangeNpssoForAccessCode).mockClear();
  store.grant = null;
  store.npsso = store.dead;
  store.writeSafe = false;
});

test('a token renewed in the store reaches a warm process on its next call', async () => {
  await expect(authGet()).rejects.toThrow(NPSSO_INVALID);

  // Another instance took the paste: this process gets no reset, only the store.
  store.npsso = store.live;

  await expect(authGet()).resolves.toEqual({ accessToken: 'access' });
});

test('a refused token is recorded when the process owns its store', async () => {
  store.writeSafe = true;

  await expect(authGet()).rejects.toThrow(NPSSO_INVALID);

  expect(npssoDeathRecord).toHaveBeenCalledWith(store.dead);
});

test('a death the store refuses to take hides neither the refusal nor a token', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const refusal = new Error(`quota, command was: ["SET","${ store.dead }"]`);
  store.writeSafe = true;
  // The grant dies first, then the npsso behind it.
  grantStore(11, 0);
  vi.mocked(exchangeRefreshTokenForAuthTokens).mockResolvedValueOnce(
    {} as never,
  );
  vi.mocked(refreshGrantDeathRecord).mockRejectedValueOnce(refusal);
  vi.mocked(npssoDeathRecord).mockRejectedValueOnce(refusal);

  await expect(authGet()).rejects.toThrow(NPSSO_INVALID);

  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toContain(store.dead);
});

test("a refused token writes no death when the store is not this process's own", async () => {
  await expect(authGet()).rejects.toThrow(NPSSO_INVALID);

  expect(npssoDeathRecord).not.toHaveBeenCalled();
});

test('a grant with more than three days left is refreshed and the npsso is not spent', async () => {
  grantStore(6, 4);
  store.npsso = store.live;

  await expect(authGet()).resolves.toEqual({ accessToken: 'refreshed' });
  expect(exchangeNpssoForAccessCode).not.toHaveBeenCalled();
});

test('a refresh that reports no expiry is not read as zero days left', async () => {
  grantStore(1, 9);
  store.refreshLeft = Number.NaN;
  store.npsso = store.live;

  await expect(authGet()).resolves.toEqual({ accessToken: 'refreshed' });
  expect(exchangeNpssoForAccessCode).not.toHaveBeenCalled();
});

test('a grant with three days left is re-minted early from a live npsso', async () => {
  grantStore(7, 3);
  store.npsso = store.live;
  store.writeSafe = true;

  await expect(authGet()).resolves.toEqual({ accessToken: 'access' });
  expect(vi.mocked(refreshGrantSave).mock.calls[ 0 ]?.[ 0 ]).toMatchObject({
    expiresIn: 863_999,
    token:     'refresh',
  });
});

test('a dead npsso found early is recorded, and the old grant keeps the app up', async () => {
  grantStore(8, 2);
  store.writeSafe = true;

  await expect(authGet()).resolves.toEqual({ accessToken: 'refreshed' });
  expect(npssoDeathRecord).toHaveBeenCalledWith(store.dead);
  expect(vi.mocked(refreshGrantSave).mock.calls[ 0 ]?.[ 0 ]).toMatchObject({
    token: 'old-grant',
  });
});

interface Answer {
  error?: { message: string };
  titles: string[];
}

const HTML = 'Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON';

const refused = { error: { message: 'Expired token' } } as Answer;

/** Moves the clock, so the session in memory is this many minutes old. */
const sessionAge = (minutes: number) => {
  vi.useFakeTimers({ now: Date.now() + minutes * 60_000, toFake: [ 'Date' ] });
};

test('a session refused minutes after its sign-in starts no new one', async () => {
  grantStore(1, 9);
  await authGet();
  sessionAge(4);
  vi.mocked(exchangeRefreshTokenForAuthTokens).mockClear();
  const call = vi.fn(() => Promise.resolve(refused));

  await expect(psnCall('trophy list', 'titles', call)).rejects.toThrow(
    'trophy list: Expired token',
  );
  expect(call).toHaveBeenCalledOnce();
  expect(exchangeRefreshTokenForAuthTokens).not.toHaveBeenCalled();
});

test('a session PSN drops before its end is replaced, and the call asked again', async () => {
  grantStore(1, 9);
  await authGet();
  sessionAge(6);

  const lists = { titles: [ 'A' ] };
  const slow = Promise.withResolvers<Answer>();
  vi.mocked(exchangeRefreshTokenForAuthTokens).mockClear();

  // Asked together, refused one after the other: one new sign-in serves both.
  const first = psnCall(
    'trophy list',
    'titles',
    vi.fn(() => Promise.resolve(lists)).mockResolvedValueOnce(refused),
  );
  const second = psnCall(
    'playtime',
    'titles',
    vi.fn(() => Promise.resolve(lists)).mockReturnValueOnce(slow.promise),
  );

  await expect(first).resolves.toBe(lists);
  slow.resolve(refused);
  await expect(second).resolves.toBe(lists);
  expect(exchangeRefreshTokenForAuthTokens).toHaveBeenCalledOnce();
});

test.each([
  [ 'a refusal sent as data', { error: { message: 'Too many requests' } }],
  [ 'an answer with no list in it', {}],
])('%s is a named error, asked once', async (_case, answer) => {
  grantStore(1, 9);
  const call = vi.fn(() => Promise.resolve(answer as Answer));

  await expect(psnCall('trophy list', 'titles', call)).rejects.toThrow(
    'trophy list: ',
  );
  expect(call).toHaveBeenCalledOnce();
});

test('an html page is not read as a dropped session', async () => {
  grantStore(1, 9);
  const call = vi.fn(() => Promise.reject<Answer>(new SyntaxError(HTML)));

  await expect(psnCall('trophy list', 'titles', call)).rejects.toThrow(
    `trophy list: ${ HTML }`,
  );
  expect(call).toHaveBeenCalledOnce();
});

test('a resolver fault still reaches the line that explains it', async () => {
  grantStore(1, 9);
  const socket = Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' });
  const call = () =>
    Promise.reject<Answer>(new TypeError('fetch failed', { cause: socket }));

  await expect(psnCall('trophy list', 'titles', call)).rejects.toMatchObject({
    cause: socket,
  });
});

const NEVER = Promise.withResolvers<never>().promise;

test('a call PSN never answers ends in a named error', async () => {
  grantStore(1, 9);
  await authGet();
  vi.useFakeTimers();

  const asked = expect(
    psnCall('trophy list', 'titles', () => NEVER),
  ).rejects.toThrow('trophy list: PSN did not answer');
  await vi.advanceTimersByTimeAsync(10_000);
  await asked;
});

test('a stuck sign-in frees the next caller, and is not a dead token', async () => {
  store.npsso = store.live;
  store.writeSafe = true;
  vi.mocked(exchangeNpssoForAccessCode).mockReturnValueOnce(NEVER);
  vi.useFakeTimers();

  const asked = expect(authGet()).rejects.toThrow('PSN sign-in did not answer');
  await vi.advanceTimersByTimeAsync(10_000);
  await asked;

  expect(npssoDeathRecord).not.toHaveBeenCalled();
  await expect(authGet()).resolves.toEqual({ accessToken: 'access' });
});
