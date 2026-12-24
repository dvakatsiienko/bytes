import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

// `extends` hands over rules and plugins only, so `lint` is spread: its env and globals must reach oxlint too
export default {
  ...lint,
  extends:   [ look ],
  overrides: [
    ...(lint.overrides ?? []),
    // next reads a page's default export
    {
      files: [ '**/page.dev.tsx' ],
      rules: { 'import/no-default-export': 'off' },
    },
  ],
  settings: {
    ...lint.settings,
    'better-tailwindcss': {
      entryPoint: `${ import.meta.dirname }/src/theme/site.css`,
    },
  },
};
