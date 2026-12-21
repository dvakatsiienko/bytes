import type { OxlintConfig } from 'oxlint';

import { plugin } from './plugin.ts';

// the mistakes: rules that catch broken code, keep it readable and keep several agents on one style.
// 📌 no rule or option newer than oxlint 1.87, the version `bun lint` follows: both run this file

const mistakes = {
  'array-callback-return':       'error',
  eqeqeq:                        [ 'error', 'always', { null: 'ignore' }],
  'no-constructor-return':       'error',
  'no-param-reassign':           [ 'error', { props: false }],
  'no-promise-executor-return':  [ 'error', { allowVoid: true }],
  'no-return-assign':            'error',
  'no-self-compare':             'error',
  'no-template-curly-in-string': 'error',
  'no-unused-vars':              'error',
} satisfies Rules;

// the React Compiler's rules read working code strictly: a ref moved on render, a draft reset in an effect.
// a warning until the first apps show which of them find real bugs
const compiler = {
  'react/purity':              'warn',
  'react/refs':                'warn',
  'react/set-state-in-effect': 'warn',
} satisfies Rules;

const react = {
  // a prop or state changed in place never redraws
  'react/immutability':                      'error',
  'react/hook-use-state':                    'warn',
  'react/jsx-key':                           [ 'error', { checkFragmentShorthand: true }],
  'react/jsx-no-constructed-context-values': 'error',
  'react/jsx-no-duplicate-props':            'error',
  'react/jsx-no-target-blank':               'error',
  'react/no-array-index-key':                'warn',
  'react/no-danger':                         'warn',
  'react/no-render-return-value':            'error',
  'react/no-unstable-nested-components':     'error',
  'react/rules-of-hooks':                    'error',
} satisfies Rules;

// a boolean prop reads as a question: `isOpen`, `hasError`. the names html itself uses stay
const ASKS = '^(is|has|can|should|will|with)[A-Z]';
const HTML =
  '^(autoFocus|checked|disabled|hidden|multiple|open|readOnly|required)$';

const readable = {
  'names/boolean-prop-naming':     [ 'error', { rule: `${ ASKS }|${ HTML }` }],
  'default-case-last':             'error',
  'no-else-return':                'error',
  'no-lonely-if':                  'error',
  'no-nested-ternary':             'warn',
  'no-unneeded-ternary':           'error',
  'no-useless-concat':             'error',
  'no-useless-rename':             'error',
  'no-var':                        'error',
  'object-shorthand':              'error',
  'one-var':                       [ 'error', 'never' ],
  'prefer-const':                  'error',
  'prefer-template':               'error',
  'react/jsx-boolean-value':       'error',
  'react/jsx-no-useless-fragment': [ 'error', { allowExpressions: true }],
  'react/self-closing-comp':       'error',
  yoda:                            'error',
} satisfies Rules;

const consistent = {
  'import/no-default-export':           'error',
  'import/no-duplicates':               'error',
  'typescript/consistent-type-imports': [
    'error',
    { fixStyle: 'inline-type-imports' },
  ],
  'typescript/no-explicit-any':       'error',
  'typescript/no-non-null-assertion': 'warn',
} satisfies Rules;

// oxlint takes a config file's default export alone, and so do the tools these files configure
const needsDefaultExport = [
  '**/*.config.{ts,mts,js,mjs}',
  '**/*.d.ts',
  '**/app/**/{layout,page,loading,error,not-found,default}.tsx',
  '**/convex/**',
  '**/{proxy,middleware,_middleware}.ts',
];

export const lint = {
  jsPlugins: [ plugin('names', 'eslint-plugin-react') ],
  settings:  { react: { version: '19.3' } },
  plugins:   [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'react',
    'import',
    'jsx-a11y',
  ],
  categories: { correctness: 'error' },
  env:        { browser: true, es2024: true, node: true },
  globals:    { __DEV__: 'readonly', __PROD__: 'readonly', __STAGE__: 'readonly' },
  rules:      { ...mistakes, ...compiler, ...react, ...readable, ...consistent },
  overrides:  [
    { files: needsDefaultExport, rules: { 'import/no-default-export': 'off' } },
  ],
} satisfies OxlintConfig;

type Rules = NonNullable<OxlintConfig[ 'rules' ]>;
