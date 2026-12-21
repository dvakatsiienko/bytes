import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

// `extends` hands over rules and plugins only, so `lint` is spread: its env and globals must reach oxlint too
export default {
  ...lint,
  extends:   [ look ],
  overrides: [
    ...lint.overrides,
    // the dev script hands itself its own port, no turbo task reads it
    { files: [ 'script/**' ], rules: { 'turbo/no-undeclared-env-vars': 'off' } },
  ],
  settings: {
    ...lint.settings,
    'better-tailwindcss': {
      entryPoint: `${ import.meta.dirname }/src/theme.css`,
    },
  },
};
