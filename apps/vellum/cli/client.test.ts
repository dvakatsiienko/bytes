import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { DESIGN_FOLDERS } from '../wire/index.ts';

const studio = mkdtempSync(join(tmpdir(), 'vellum-studio-'));

for (const folder of DESIGN_FOLDERS) mkdirSync(join(studio, folder));

/** its health is whole, and every other answer is cut in its middle, as by a server that is stopped */
const server = createServer((req, res) => {
  if (req.url === '/api/health') {
    res.end(
      JSON.stringify({ app: 'vellum', designs: join(studio, 'designs') }),
    );

    return;
  }
  res.writeHead(200, { 'content-length': '100' });
  res.write('{"name":', () => res.destroy());
});

beforeAll(async () => {
  server.listen(0, 'localhost');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  vi.stubEnv('VELLUM_URL', `http://localhost:${ port }`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

it('tells an answer cut in its middle as a server that went away, so a `wait` tries again', async () => {
  const { post, readFromServer } = await import('./client.ts');
  const design = join(studio, 'designs/shop');
  await expect(readFromServer(design)).rejects.toThrow('the server went away');
  await expect(post(design, 'delivered')).rejects.toThrow(
    'the server went away',
  );
});

it('takes a design from the folder under either name, one that moved while the server runs too', async () => {
  const { designPath } = await import('./client.ts');
  const old = join(studio, DESIGN_FOLDERS[ 1 ], 'shop');
  expect(await designPath(old)).toBe('/api/designs/shop');
  await expect(designPath(join(tmpdir(), 'shop'))).rejects.toThrow(
    'is not one of',
  );
  rmdirSync(join(studio, 'designs'));
  expect(await designPath(old)).toBe('/api/designs/shop');
});
