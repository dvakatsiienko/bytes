import { describe, expect, it } from 'vitest';

import { faviconSvg, tabTitle } from './tab.ts';

describe('the open count', () => {
  it('leads the tab title', () => {
    expect(tabTitle('speak', 3)).toBe('(3) speak · vellum');
  });

  it('leaves the title when nothing is open', () => {
    expect(tabTitle('speak', 0)).toBe('speak · vellum');
  });

  it('is drawn on the favicon', () => {
    expect(faviconSvg(3)).toContain('>3</text>');
  });

  it('is absent from the favicon when nothing is open', () => {
    expect(faviconSvg(0)).not.toContain('<text');
  });
});
