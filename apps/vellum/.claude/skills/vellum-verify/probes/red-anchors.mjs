// red-anchors.mjs [SKILL.md] — every `red:` line of the kit names a line of today's code: one 🐞 line for each that is gone.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = join(import.meta.dirname, '../../../..');
const skill = process.argv[ 2 ] ?? join(import.meta.dirname, '../SKILL.md');
const FILE = /^(?:cli|layout|server|src|wire)\/[\w./-]+\.(?:css|tsx?)$/u;
/** a call spread over lines by the formatter is the same call */
const flat = (text) => text.replaceAll(/\s+/gu, '');

let isRed = false;
/** the name of the check that goes red, and what is said about it, are no code */
let isTold = false;
let file;
/** how the line before ended: a list of planted lines goes on in the next one */
let last = '';
let count = 0;
let gone = 0;

for (const [ index, line ] of readFileSync(skill, 'utf8').split('\n').entries()) {
  const starts = line.trimStart().startsWith('- ');
  if (starts || line.trim() === '') isRed = false;
  const at = line.indexOf('red: ');
  if (at !== -1) {
    isRed = true;
    file = undefined;
    last = '';
  }
  if (!isRed) continue;

  // two marks hold code that is only planted
  const said = line.slice(Math.max(at, 0)).replaceAll(/``.+?``/gu, '');

  for (const { 0: whole, 1: token, index: from } of said.matchAll(
    /`([^`]+)`/gu,
  )) {
    const before =
      said.slice(0, from).trim() === '' ? last : said.slice(0, from).trimEnd();
    if (before.endsWith(';') || FILE.test(token)) isTold = false;
    if (token.startsWith('🐞')) isTold = true;
    if (FILE.test(token)) {
      file = token;
      if (existsSync(join(app, file))) continue;
    } else if (file === undefined || isTold || before.endsWith('→')) continue;
    count += 1;
    if (
      file !== token &&
      existsSync(join(app, file)) &&
      flat(readFileSync(join(app, file), 'utf8')).includes(flat(token))
    )
      continue;
    gone += 1;
    console.log(`🐞 SKILL.md:${ index + 1 } ${ file } has no ${ whole }`);
  }
  last = said.trimEnd();
}
console.log(
  gone === 0
    ? `✅ all ${ count } planted lines are in the code`
    : `🐞 ${ gone } of ${ count } planted lines are gone`,
);
process.exit(gone === 0 && count > 0 ? 0 : 1);
