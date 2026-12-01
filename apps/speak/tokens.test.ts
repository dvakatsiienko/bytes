import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import tokens from './design/tokens.json';

const css = readFileSync(new URL('./src/theme.css', import.meta.url), 'utf8');

// the kit's L2 names theme.css sets, each from one role in a theme of tokens.json
const L2_ROLES = [
  ['--background', 'bg.ground'],
  ['--card', 'bg.surface'],
  ['--muted', 'bg.well'],
  ['--foreground', 'fg.ink'],
  ['--muted-foreground', 'fg.muted'],
  ['--primary', 'fg.accent'],
  ['--destructive', 'fg.bad'],
  ['--ok', 'fg.ok'],
  ['--border', 'decor.line'],
  ['--wave', 'ui.wave'],
] as const;

describe('theme.css holds the tokens', () => {
  for (const [theme, selector] of [
    ['paper', ':root'],
    ['night', '.dark'],
  ] as const) {
    it(`sets every L2 colour of ${theme} on ${selector}`, () => {
      const block = blockOf(selector);
      const actual = L2_ROLES.map(([name]) => [name, varIn(block, name)]);
      const expected = L2_ROLES.map(([name, role]) => [
        name,
        roleOf(tokens.color[theme], role),
      ]);
      expect(actual).toEqual(expected);
    });
  }

  it('gives each brand its own colour', () => {
    const brands = Object.entries(tokens.color.brand).filter(
      ([name]) => name !== 'meter',
    );
    for (const [name, token] of brands) {
      expect(varIn(css, `--color-brand-${name}`)).toBe(token.$value);
    }
  });
});

/* Helpers */
function blockOf(selector: string) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`theme.css has no ${selector} block`);
  return css.slice(start, css.indexOf('}', start));
}

function varIn(text: string, name: string) {
  return text.match(new RegExp(`${name}:\\s*([^;]+);`, 'u'))?.[1]?.trim();
}

function roleOf(theme: object, path: string) {
  const token = path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key],
      theme,
    );
  return (token as { $value: string }).$value;
}
