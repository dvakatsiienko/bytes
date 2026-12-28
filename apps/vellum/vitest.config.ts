import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** the job store, the ask states and the view maths run in node; the controls are kit's, tested in kit */
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    // a test announces rounds of its own: their screen copies stay out of the real place
    env:         { VELLUM_JOBS: join(tmpdir(), 'vellum-test-jobs') },
    environment: 'node',
    include:     [ '{cli,layout,server,src,wire}/**/*.test.ts' ],
    setupFiles:  [ './server/no-sync.ts' ],
  },
});
