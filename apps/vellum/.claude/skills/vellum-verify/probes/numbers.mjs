// the hidden numbers in a job's boards, beside the boards they were copied from:
//   node numbers.mjs <boards> <boards before>   `<n> boards, <n> numbers`, or what is wrong with the first bad one
//   node numbers.mjs <boards> strip <board>     takes that board's numbers out, as a script that writes it anew does
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [ boards, other, board ] = process.argv.slice(2);
const NUMBER = / data-vellum="([^"]*)"/gu;
const read = (dir, name) => readFileSync(join(dir, name), 'utf8');

if (other === 'strip')
  writeFileSync(
    join(boards, board),
    read(boards, board).replaceAll(NUMBER, ''),
  );
else {
  let count = 0;
  let wrong;
  const names = readdirSync(boards).filter((name) => name.endsWith('.dc.html'));

  for (const name of names) {
    const html = read(boards, name);
    const numbers = [ ...html.matchAll(NUMBER) ].map(([ , number ]) => number);
    count += numbers.length;
    if (numbers.length === 0) wrong ??= `no number in ${ name }`;
    if (new Set(numbers).size !== numbers.length)
      wrong ??= `one number twice in ${ name }`;
    if (
      html.replaceAll(NUMBER, '') !== read(other, name).replaceAll(NUMBER, '')
    )
      wrong ??= `more than the numbers changed in ${ name }`;
  }
  console.log(wrong ?? `${ names.length } boards, ${ count } numbers`);
}
