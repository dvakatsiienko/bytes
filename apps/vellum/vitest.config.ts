import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** the design store, the decision states and the view maths run in node; the controls are kit's, tested in kit */
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    // a test announces rounds of its own: their screen copies stay out of the real place
    env:         { VELLUM_DESIGNS: join(tmpdir(), 'vellum-test-designs') },
    environment: 'node',
    include:     [ '{cli,layout,server,src,wire}/**/*.test.ts' ],
    setupFiles:  [ './server/no-sync.ts' ],
  },
});
