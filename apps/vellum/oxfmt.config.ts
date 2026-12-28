import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  ignorePatterns: [
    ...format.ignorePatterns,
    // files as the build before the rename wrote them, byte for byte
    'server/old-names/**',
  ],
  sortTailwindcss: { stylesheet: './src/theme.css' },
};
