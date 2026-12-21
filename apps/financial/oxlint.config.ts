import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

// `extends` hands over rules and plugins only, so `lint` is spread: its env and globals must reach oxlint too
export default {
  ...lint,
  extends:  [ look ],
  settings: {
    ...lint.settings,
    'better-tailwindcss': {
      entryPoint: `${ import.meta.dirname }/src/theme/global.css`,
    },
  },
};
