import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import tokens from './design/tokens.json';

const css = readFileSync(new URL('./src/theme.css', import.meta.url), 'utf8');

// the kit's L2 names theme.css sets, each from one role in a theme of tokens.json
const L2_ROLES = [
  [ '--background', 'bg.ground' ],
  [ '--card', 'bg.surface' ],
  [ '--muted', 'bg.well' ],
  [ '--foreground', 'fg.ink' ],
  [ '--muted-foreground', 'fg.muted' ],
  [ '--primary', 'fg.accent' ],
  [ '--destructive', 'fg.bad' ],
  [ '--ok', 'fg.ok' ],
  [ '--warn', 'fg.warn' ],
  [ '--border', 'decor.line' ],
  [ '--wave', 'ui.wave' ],
] as const;

// speak's own names beside the kit's, the same in both themes
const THEME_ROLES = [
  [ '--color-pill', 'chrome.bg.bar' ],
  [ '--color-pill-ink', 'chrome.fg.ink' ],
  [ '--color-pill-muted', 'chrome.fg.muted' ],
  [ '--color-pill-line', 'chrome.decor.line' ],
  [ '--color-pill-hover', 'chrome.decor.hover' ],
  [ '--color-pill-accent', 'chrome.fg.accent' ],
  [ '--color-pill-ok', 'chrome.fg.ok' ],
  [ '--color-pill-bad', 'chrome.fg.bad' ],
  [ '--color-pill-week', 'chrome.ui.week' ],
  [ '--color-meter', 'brand.meter' ],
  [ '--color-on-brand', 'brand.on-brand' ],
  ...[ 'elevenlabs', 'fish', 'kokoro', 'speechify', 'system' ].map(
    (engine) => [ `--color-brand-${ engine }`, `brand.${ engine }` ] as const,
  ),
] as const;

describe('theme.css holds the tokens', () => {
  for (const [ theme, selector ] of [
    [ 'paper', ':root' ],
    [ 'night', '.dark' ],
  ] as const) {
    it(`sets every L2 colour of ${ theme } on ${ selector }`, () => {
      const block = blockOf(selector);
      const actual = L2_ROLES.map(([ name ]) => [ name, varIn(block, name) ]);
      const expected = L2_ROLES.map(([ name, role ]) => [
        name,
        roleOf(tokens.color[ theme ], role),
      ]);
      expect(actual).toEqual(expected);
    });
  }

  it('sets the pill glass and every brand colour from the tokens', () => {
    const actual = THEME_ROLES.map(([ name ]) => [ name, varIn(css, name) ]);
    const expected = THEME_ROLES.map(([ name, role ]) => [
      name,
      roleOf(tokens.color, role),
    ]);
    expect(actual).toEqual(expected);
  });

  it('floats a popover on the chrome colours', () => {
    const { bg } = tokens.color.chrome;
    expect([
      varIn(blockOf(':root'), '--popover'),
      varIn(blockOf('.dark'), '--popover'),
      varIn(blockOf('html:not(.dark) .float'), '--popover'),
    ]).toEqual([ bg.float.$value, bg[ 'bar-night' ].$value, bg.float.$value ]);
  });
});

function blockOf(selector: string) {
  const start = css.indexOf(`${ selector } {`);
  if (start < 0) throw new Error(`theme.css has no ${ selector } block`);

  return css.slice(start, css.indexOf('}', start));
}

function varIn(text: string, name: string) {
  return text.match(new RegExp(`${ name }:\\s*([^;]+);`, 'u'))?.[ 1 ]?.trim();
}

function roleOf(theme: object, path: string) {
  const token = path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[ key ],
      theme,
    );

  return (token as { $value: string }).$value;
}
