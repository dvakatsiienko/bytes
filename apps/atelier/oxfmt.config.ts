import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  // written by glyphs.py
  ignorePatterns:  [ ...format.ignorePatterns, 'art/fonts/glyphs.json' ],
  sortTailwindcss: { stylesheet: './src/theme.css' },
};
