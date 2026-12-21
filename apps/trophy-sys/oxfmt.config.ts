import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  // the build writes a bundle over the committed stub
  ignorePatterns:  [ ...format.ignorePatterns, 'api/**' ],
  sortTailwindcss: { stylesheet: './src/web/theme.css' },
};
