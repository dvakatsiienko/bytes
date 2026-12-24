import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental:    {
    agentUpgrade:               false,
    turbopackRustReactCompiler: true,
    useTypeScriptCli:           true,
  },
  // `*.dev.*` serves the dev badge and the pages `paper:write` prints, and is no part of a build
  pageExtensions:     isDev ? [ 'tsx', 'ts', 'dev.ts', 'dev.tsx' ] : [ 'tsx', 'ts' ],
  partialPrefetching: true,
  reactCompiler:      true,
  reactStrictMode:    true,
  // the old site's second page
  redirects:          () => [{ destination: '/', permanent: true, source: '/cover' }],
  transpilePackages:  [ '@ui/kit' ],
  turbopack:          { rules: { '*.css': { loaders: [ '@tailwindcss/turbopack' ] } } },
};

export default nextConfig;
