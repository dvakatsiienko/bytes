import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { FACES } from '../layout/index.ts';
import type { Face } from '../layout/index.ts';
import { appDir } from '../server/place.ts';

/**
 * How wide the page draws each letter, taken from the page itself: `node scripts/words-measure.ts <url>` writes
 * `layout/widths.ts` from any page of a running server. Again after a new font, a new size, or a macOS that draws its own letters wider.
 */

/** the letters a table holds one by one; any other counts as the widest of its kind */
const RANGES = [
  [ 0x20, 0x7e ],
  [ 0xa0, 0x17f ],
  [ 0x391, 0x3c9 ],
  [ 0x400, 0x4ff ],
  [ 0x2010, 0x203a ],
  [ 0x20a0, 0x20bf ],
  [ 0x2100, 0x214f ],
  [ 0x2190, 0x23ff ],
  [ 0x2500, 0x27bf ],
] as const;
const EMOJI = [ '🙂', '🚀', '✅', '👩‍💻', '🇺🇦', '❤️', '1️⃣', '👍🏽', '🏴‍☠️' ];
const WIDE = [ '語', '한', 'ア', '。', 'Ａ', '！' ];

/** a page the app draws, to measure words on */
export const openPage = async (url: string, session: string) => {
  // a tool of the mac, no package of this repo
  const browser = 'agent-browser';
  const ab = (...args: string[]) =>
    execFileSync(browser, [ '--session', session, ...args ], {
      encoding: 'utf8',
    }).trim();
  ab('open', url);
  const socket = new WebSocket(ab('get', 'cdp-url'));
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', reject);
  });
  let calls = 0;
  const ask = <T>(
    sessionId: string | undefined,
    method: string,
    params: object = {},
  ): Promise<T> => {
    calls += 1;
    const id = calls;

    return new Promise((resolve, reject) => {
      const hear = ({ data }: MessageEvent) => {
        const said = JSON.parse(String(data));
        if (said.id !== id) return;
        socket.removeEventListener('message', hear);
        if (said.error) reject(new Error(`${ method }: ${ said.error.message }`));
        else resolve(said.result);
      };
      socket.addEventListener('message', hear);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  };
  const { targetInfos } = await ask<{
    targetInfos: { targetId: string; type: string; url: string }[];
  }>(undefined, 'Target.getTargets');
  const target = targetInfos.find(
    (one) => one.type === 'page' && one.url.startsWith(new URL(url).origin),
  );
  const { sessionId } = await ask<{ sessionId: string }>(
    undefined,
    'Target.attachToTarget',
    { flatten: true, targetId: target?.targetId },
  );
  const call = <T>(method: string, params?: object) =>
    ask<T>(sessionId, method, params);
  const run = async <T>(work: string): Promise<T> => {
    const { exceptionDetails, result } = await call<{
      exceptionDetails?: { exception?: { description?: string } };
      result:            { value: T };
    }>('Runtime.evaluate', {
      awaitPromise:  true,
      expression:    work,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description ?? 'no answer');

    return result.value;
  };

  return {
    call,
    close: () => {
      socket.close();
      ab('close');
    },
    run,
  };
};

/** how wide each of these stands on one line, in 1/64 px, which is what a browser lays out in */
export const widthsOn = (
  page: Page,
  face: Face,
  words: readonly string[],
): Promise<number[]> =>
  page.run(`(async () => {
    const words = ${ JSON.stringify(words) };
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;font-weight:${ FACES[ face ].weight };font-size:${ FACES[ face ].size }px';
    const spans = words.map((text) => {
      const span = document.createElement('span');
      span.style.cssText = 'position:absolute;white-space:pre';
      span.textContent = text;
      return span;
    });
    box.append(...spans);
    document.body.append(box);
    await document.fonts.load('${ FACES[ face ].weight } ${ FACES[ face ].size }px "Hanken Grotesk Variable"', words.join(''));
    await document.fonts.ready;
    const widths = spans.map((span) => Math.round(span.getBoundingClientRect().width * 64));
    box.remove();
    return widths;
  })()`);

/** the fonts the page took these letters from */
export const fontsOn = async (page: Page, words: string) => {
  await page.run(`(async () => {
    const span = document.createElement('span');
    span.id = 'words-measure';
    span.style.cssText = 'position:fixed;top:0;left:0';
    span.textContent = ${ JSON.stringify(words) };
    document.body.append(span);
    // the fonts are told of what is drawn
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  })()`);
  await page.call('DOM.enable');
  await page.call('CSS.enable');
  const { root } = await page.call<{ root: { nodeId: number } }>(
    'DOM.getDocument',
  );
  const { nodeId } = await page.call<{ nodeId: number }>('DOM.querySelector', {
    nodeId:   root.nodeId,
    selector: '#words-measure',
  });
  const { fonts } = await page.call<{
    fonts: { postScriptName: string }[];
  }>('CSS.getPlatformFontsForNode', { nodeId });
  await page.run(`document.querySelector('#words-measure').remove()`);

  // a font's family is told in the mac's own language
  return fonts.map(({ postScriptName }) => postScriptName).toSorted();
};

/** every letter of a range, in order; one no font draws alone is still one */
const lettersOf = ([ first, last ]: readonly [number, number]) =>
  Array.from({ length: last - first + 1 }, (_, index) =>
    String.fromCodePoint(first + index),
  );

/** the signs that turn the way of reading would hide the rest */
export const ALL_LETTERS = [ ...RANGES.flatMap(lettersOf), ...EMOJI, ...WIDE ]
  .filter((letter) => !/^\p{C}|^\p{Z}/u.test(letter))
  .join(' ');

const measure = async (url: string) => {
  const page = await openPage(url, 'vellum-words-measure');
  const letters: Record<string, string> = {};
  const emoji: Record<string, number> = {};
  const wide: Record<string, number> = {};

  for (const face of Object.keys(FACES) as Face[]) {
    for (const range of RANGES) {
      const widths = await widthsOn(page, face, lettersOf(range));
      letters[ `${ face } ${ range[ 0 ].toString(16) }` ] = widths.join(' ');
    }
    emoji[ face ] = Math.max(...(await widthsOn(page, face, EMOJI)));
    wide[ face ] = Math.max(...(await widthsOn(page, face, WIDE)));
  }
  const fonts = await fontsOn(page, ALL_LETTERS);
  page.close();
  const file = join(appDir, 'layout/widths.ts');
  writeFileSync(
    file,
    `/** made by \`node scripts/words-measure.ts <url>\`, never by hand: how wide the page draws each letter, in 1/64 px, one after another from the first of its range */
export const LETTERS: Readonly<Record<string, string>> = ${ JSON.stringify(letters, null, 2) };
/** the widest one */
export const EMOJI = ${ JSON.stringify(emoji) };
/** a Chinese, Japanese or Korean one */
export const WIDE = ${ JSON.stringify(wide) };
/** where the page took them from, on the mac it was measured on */
export const FONTS = ${ JSON.stringify(fonts) };
`,
  );
  execFileSync('bunx', [ 'oxc-polish', file ], { cwd: appDir });
  console.log(`words-measure: ${ file }\n  ${ fonts.join(', ') }`);
};

if (import.meta.main) {
  const [ url ] = process.argv.slice(2);
  if (!url) {
    console.error('words-measure: <url>, any page of a running server');
    process.exit(2);
  }
  await measure(url);
}

type Page = Awaited<ReturnType<typeof openPage>>;
