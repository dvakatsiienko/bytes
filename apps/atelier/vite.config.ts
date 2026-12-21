import { fileURLToPath } from 'node:url';
import vitePluginTailwind from '@tailwindcss/vite';
import { buildBadgeVite } from '@ui/kit/lib/build-server';
import vitePluginReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { atelierApi } from './server/plugin.ts';

export default defineConfig({
  plugins: [
    vitePluginReact({ compiler: true }),
    vitePluginTailwind(),
    buildBadgeVite(),
    atelierApi(),
  ],
  resolve: {
    alias:  { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: [ 'react', 'react-dom' ],
  },
  server: {
    allowedHosts: [ '.local' ],
    // open on the lan so a phone on the same wi-fi can view it; `.local` = the mac's bonjour name
    host:         true,
    port:         Number(process.env.PORT ?? 5180),
    strictPort:   true,
    // shots and exports land here while the server runs; none of it is a module
    watch:        { ignored: [ '**/takes/**', '**/out/**' ] },
  },
});
