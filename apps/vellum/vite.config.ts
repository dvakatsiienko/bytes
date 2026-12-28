import { fileURLToPath } from 'node:url';
import vitePluginTailwind from '@tailwindcss/vite';
import { buildBadgeVite } from '@ui/kit/lib/build-server';
import vitePluginReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// the page alone: its data comes from vellum's own server, one port below
const port = Number(process.env.PORT ?? 5182);
const toServer = {
  // the host stays the page's own, which is what the server holds a write's origin against
  changeOrigin: false,
  target:       process.env.VELLUM_URL ?? `http://localhost:${ port - 1 }`,
};

export default defineConfig({
  plugins: [
    vitePluginReact({ compiler: true }),
    vitePluginTailwind(),
    buildBadgeVite(),
  ],
  resolve: {
    alias:  { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: [ 'react', 'react-dom' ],
  },
  server: {
    port,
    proxy: {
      '/api/blueprints': toServer,
      '/api/health':     toServer,
      '/api/designs':    toServer,
      '/awake':          toServer,
      '/screens':        toServer,
    },
    strictPort: true,
    watch:      { ignored: [ '**/fixtures/**', '**/.runtime/**', '**/dist/**' ] },
  },
});
