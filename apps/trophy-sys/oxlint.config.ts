import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

export default {
  ...lint,
  extends:        [ look ],
  ignorePatterns: [ 'api/**' ],
  overrides:      [
    ...lint.overrides,
    // Vercel finds the serverless function by its default export
    {
      files: [ 'src/server/handler.ts' ],
      rules: { 'import/no-default-export': 'off' },
    },
  ],
  settings: {
    ...lint.settings,
    'better-tailwindcss': {
      entryPoint: `${ import.meta.dirname }/src/web/theme.css`,
    },
  },
};
