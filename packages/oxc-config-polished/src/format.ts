import type { OxfmtConfig } from 'oxfmt';

const group = (groupName: string, ...elementNamePattern: string[]) => ({
  elementNamePattern,
  groupName,
});

// the first match wins, so `lib-api` stands before `lib`
const importGroups = [
  group('react', 'react'),
  group('router', 'react-router'),
  group('helpers', 'ramda', 'use-debounce'),
  group('motion', 'motion', 'motion/**'),
  group('class-names', 'cva', 'classnames', 'clsx'),

  group('app', '@/app/**'),
  group('pages', '@/pages/**'),
  group('components', '@/components/**'),
  group('elements', '@/elements/**'),

  group('lib-api', '@/lib/api', '@/lib/api/**'),
  group('lib', '@/lib', '@/lib/**'),
  group('app-helpers', '@/helpers/**'),
  group('utils', '@/utils/**'),
  group('hooks', '@/hooks/**'),

  group('parts', './parts/**'),
];

const blankLine = { newlinesBetween: true } as const;

const importOrder = [
  'builtin',
  'react',
  'router',
  'helpers',
  'motion',
  'class-names',
  'external',
  blankLine,
  'app',
  'pages',
  'components',
  'elements',
  blankLine,
  'lib',
  'lib-api',
  'app-helpers',
  'utils',
  'hooks',
  blankLine,
  'parts',
  'unknown',
];

export const format = {
  arrowParens:     'always',
  bracketSameLine: true,
  bracketSpacing:  true,
  endOfLine:       'lf',
  jsxSingleQuote:  true,
  printWidth:      80,
  quoteProps:      'as-needed',
  semi:            true,
  singleQuote:     true,
  ignorePatterns:  [
    '**/{.generated,_generated,generated}/**',
    '**/next-env.d.ts',
    // vellum writes a part a line, so a change of one is a diff of one
    '**/*.canvas.json',
    '**/*.blueprint.json',
  ],
  sortImports: {
    customGroups:    importGroups,
    groups:          importOrder,
    newlinesBetween: false,
  },
  // a manifest keeps its hand-set order, held by `package-json-shape`
  sortPackageJson: false,
  sortTailwindcss: true,
  tabWidth:        2,
  trailingComma:   'all',
  useTabs:         false,
} as const satisfies OxfmtConfig;
