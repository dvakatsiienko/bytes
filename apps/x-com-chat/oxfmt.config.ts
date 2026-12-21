import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  // written by the skills tool
  ignorePatterns:  [ ...format.ignorePatterns, 'skills-lock.json' ],
  sortTailwindcss: { stylesheet: './src/theme/init.css' },
};
