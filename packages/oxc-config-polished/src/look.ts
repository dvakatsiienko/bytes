import { fileURLToPath } from 'node:url';
import type { OxlintConfig } from 'oxlint';

type Rules = NonNullable<OxlintConfig[ 'rules' ]>;

// the look no formatter offers. it runs after the formatter and always wins, so the order is format, then fix, twice:
// sorting props moves lines, and the second round spaces them

// resolved from here, so an app needs neither plugin in its own manifest
const plugin = (name: string, specifier: string) => ({
  name,
  specifier: fileURLToPath(import.meta.resolve(specifier)),
});

const spaces = {
  'style/array-bracket-spacing': [
    'error',
    'always',
    { arraysInArrays: false, objectsInArrays: false },
  ],
  'style/computed-property-spacing': [ 'error', 'always' ],
  'style/jsx-curly-spacing':         [
    'error',
    { children: true, spacing: { objectLiterals: 'never' }, when: 'always' },
  ],
  'style/jsx-equals-spacing':     [ 'error', 'always' ],
  'style/key-spacing':            [ 'error', { align: 'value' }],
  'style/template-curly-spacing': [ 'error', 'always' ],
} satisfies Rules;

const lines = {
  'style/jsx-first-prop-new-line':         'error',
  'style/jsx-max-props-per-line':          [ 'error', { maximum: 1, when: 'multiline' }],
  'style/padding-line-between-statements': [
    'error',
    {
      blankLine: 'always',
      next:      [ 'class', 'return', 'for', 'do', 'while', 'switch', 'interface' ],
      prev:      '*',
    },
  ],
} satisfies Rules;

const order = {
  'sort/sort-classes':   'error',
  'sort/sort-jsx-props': [
    'error',
    {
      customGroups: [
        { elementNamePattern: '^(key|ref)$', groupName: 'reserved' },
        { elementNamePattern: '^on[A-Z]', groupName: 'callback' },
      ],
      groups: [
        'reserved',
        'shorthand-prop',
        'unknown',
        'multiline-prop',
        'callback',
      ],
    },
  ],
  'sort/sort-named-imports': 'error',
} satisfies Rules;

export const look = {
  jsPlugins: [
    plugin('style', '@stylistic/eslint-plugin'),
    plugin('sort', 'eslint-plugin-perfectionist'),
  ],
  rules: { ...spaces, ...lines, ...order },
} satisfies OxlintConfig;
