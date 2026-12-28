/** says, on each build, where the pdf has fallen behind the page by itself. it only warns: dima prints the pdf */
import { content } from '../src/content.ts';
import { countNow, KYIV } from '../src/lib/years.ts';
import printed from './paper-print.json' with { type: 'json' };
import { behindOf } from './paper-words.ts';

const behind = behindOf(
  printed.now,
  countNow(content, Temporal.Now.zonedDateTimeISO(KYIV)),
);

for (const line of behind) console.warn(`⚠️ paper: ${ line }`);

if (behind.length > 0)
  console.warn(
    '⚠️ paper: the site says it right, the pdf is old: bun run paper:write',
  );
