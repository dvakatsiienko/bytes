import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

export default {
  ...lint,
  extends:  [ look ],
  // the prop names are shadcn's: a rename would break every registry update
  rules:    { ...lint.rules, 'names/boolean-prop-naming': 'off' },
  settings: {
    ...lint.settings,
    'better-tailwindcss': {
      entryPoint: `${ import.meta.dirname }/src/styles/globals.css`,
    },
  },
};
