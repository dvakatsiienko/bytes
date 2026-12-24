import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental:    {
    agentUpgrade:               false,
    turbopackRustReactCompiler: true,
    useTypeScriptCli:           true,
  },
  // `route.dev.ts` serves the dev badge and is no part of a build
  pageExtensions:     isDev ? [ 'tsx', 'ts', 'dev.ts' ] : [ 'tsx', 'ts' ],
  partialPrefetching: true,
  reactCompiler:      true,
  reactStrictMode:    true,
  transpilePackages:  [ '@ui/kit' ],
  turbopack:          { rules: { '*.css': { loaders: [ '@tailwindcss/turbopack' ] } } },
};

export default nextConfig;
