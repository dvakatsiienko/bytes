import { describe, expect, it } from 'vitest';

import { isTrustedRequest, pathInside } from './guards.ts';

describe('pathInside', () => {
  it('serves a file inside the screens folder', () => {
    expect(pathInside('/design/screens', '/Main.dc.html')).toBe(
      '/design/screens/Main.dc.html',
    );
  });

  it('refuses a path that climbs out, even encoded', () => {
    expect(pathInside('/design/screens', '/..%2F..%2Fasks.json')).toBeNull();
  });
});

describe('isTrustedRequest', () => {
  const write = { 'content-type': 'application/json', host: 'localhost:5181' };

  it('takes a json write from its own page', () => {
    expect(
      isTrustedRequest({
        headers: { ...write, origin: 'http://localhost:5181' },
        method:  'POST',
      }),
    ).toBe(true);
  });

  it('refuses a write from another origin', () => {
    expect(
      isTrustedRequest({
        headers: { ...write, origin: 'http://evil.test' },
        method:  'POST',
      }),
    ).toBe(false);
  });

  it('refuses a read under another name for this mac', () => {
    expect(
      isTrustedRequest({ headers: { host: 'evil.test:5181' }, method: 'GET' }),
    ).toBe(false);
  });

  it('gives a screen in a tab no worker, which would see every other screen’s seal', () => {
    const headers = { host: 'screens.localhost:5181' };
    expect(isTrustedRequest({ headers, method: 'GET' })).toBe(true);
    expect(
      isTrustedRequest({
        headers: { ...headers, 'service-worker': 'script' },
        method:  'GET',
      }),
    ).toBe(false);
  });

  it('takes no write from a screen, in a frame or in a tab', () => {
    const write = (host: string, origin: string) =>
      isTrustedRequest({
        headers: { 'content-type': 'application/json', host, origin },
        method:  'POST',
      });
    expect(write('localhost:5181', 'http://localhost:5181')).toBe(true);
    expect(write('localhost:5181', 'null')).toBe(false);
    expect(write('localhost:5181', 'http://screens.localhost:5181')).toBe(
      false,
    );
    expect(
      write('screens.localhost:5181', 'http://screens.localhost:5181'),
    ).toBe(false);
  });

  it('refuses a write that is not json', () => {
    expect(
      isTrustedRequest({ headers: { host: 'localhost:5181' }, method: 'POST' }),
    ).toBe(false);
  });
});
