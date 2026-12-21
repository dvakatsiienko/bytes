import { fileURLToPath } from 'node:url';
import vitePluginTailwind from '@tailwindcss/vite';
import vitePluginReact from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// the server, the contract and the parsers run in node; a component runs in a real Chrome, as the kit's do: a dom
// simulator lays nothing out and computes no style, so it cannot see what a hint, a popover or a colour looks like
export default defineConfig({
  // bundled before the first test: one vite finds only mid-run reloads the browser and kills the open test (ci, 2 Dec)
  optimizeDeps: {
    include: [
      '@dnd-kit/helpers',
      '@dnd-kit/react',
      '@tanstack/react-query',
      'react-dom/client',
      'react-error-boundary',
      'sonner',
    ],
  },
  plugins: [ vitePluginReact(), vitePluginTailwind() ],
  resolve: {
    alias:  { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: [ 'react', 'react-dom' ],
  },
  test: {
    projects: [
      {
        extends: true,
        test:    { environment: 'node', include: [ '*.test.ts' ], name: 'node' },
      },
      {
        extends: true,
        test:    {
          browser: {
            enabled:   true,
            headless:  true,
            instances: [{ browser: 'chromium' }],
            provider:  playwright(),
          },
          include:    [ 'src/**/*.test.tsx' ],
          name:       'browser',
          setupFiles: [ './vitest.setup.ts' ],
        },
      },
    ],
  },
});
