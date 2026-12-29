import { format } from 'oxc-config-polished/format';

// the root's own files; an app or a package carries its own config, which wins for its files
export default {
  ...format,
  ignorePatterns: [
    ...format.ignorePatterns,
    // written by tools
    'skills-lock.json',
    '.agents/**',
    '.claude/**',
    '.cursor/**',
    '.vscode/**',
    // one part a line, in vellum's own order
    '**/*.canvas.json',
    '**/*.blueprint.json',
  ],
  sortTailwindcss: false,
};
