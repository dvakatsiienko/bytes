import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  sortTailwindcss: { stylesheet: './src/theme/global.css' },
};
