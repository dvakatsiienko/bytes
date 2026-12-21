import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/**
 * The kit tests in a real browser, not a DOM simulator. It is the one package
 * whose product IS rendering: Tailwind classes and Base UI primitives. jsdom
 * does no layout, computes nothing from a stylesheet, and ignores
 * `pointer-events: none` — so the three things most worth pinning about a
 * button are exactly the three it cannot see. Vitest's own component-testing
 * guide recommends browser mode for this.
 *
 * Chromium only. A second engine is a real cost per run and buys nothing until
 * a finding says otherwise.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          browser: {
            enabled:   true,
            headless:  true,
            instances: [{ browser: 'chromium' }],
            provider:  playwright(),
          },
          // `.ts` as well as `.tsx`: `src/lib` and `src/hooks` are plain TypeScript,
          // and a `.tsx`-only glob would skip a test there without saying so.
          exclude:    [ 'src/**/*.node.test.ts' ],
          include:    [ 'src/**/*.test.{ts,tsx}' ],
          name:       'browser',
          setupFiles: [ './vitest.setup.ts' ],
        },
      },
      // the build badge's server half runs git and probes ports, which only node can
      {
        test: {
          environment: 'node',
          include:     [ 'src/**/*.node.test.ts' ],
          name:        'node',
        },
      },
    ],
  },
});
