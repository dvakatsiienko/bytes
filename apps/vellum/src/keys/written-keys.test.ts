import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { expect, it } from 'vitest';

const app = join(import.meta.dirname, '../..');

/** the keys that stand outside the table on purpose: held in a gesture, the browser's own, or read where the table can't be */
const KEPT = {
  'src/decisions/decision.tsx':   [ '<Kbd>' ],
  'src/blueprint/drawing.tsx':    [ "event.key !== 'Tab'" ],
  'src/blueprint/part-panel.tsx': [ 'WAYS[ event.key as keyof typeof WAYS ]' ],
  'src/blueprint/use-by-tab.ts':  [ "key === 'Tab'", "key !== 'Tab'" ],
  'src/blueprint/use-ends.ts':    [ "event.key === 'Shift'" ],
  'src/blueprint/use-hand.ts':    [ "key === 'Alt'", "event.key === 'Alt'" ],
  'src/blueprint/use-stroke.ts':  [ "event.key === 'Shift'" ],
  'src/in-screen/in-screen.ts':   [ "key === 'Escape'" ],
  'src/nav/keys.ts':              [ 'LATIN.test(key)', '/^\\p{L}$/u.test(key)' ],
  'src/nav/answer-guard.ts':      [
    "event.key === 'Tab'",
    "event.key === 'Escape'",
    "key === 'Escape'",
    "key === 'Tab'",
    "key === 'Enter'",
    "key === 'Enter'",
  ],
  'src/screen/frame.ts': [ "said.key === 'Escape'" ],
};

const NAMED = 'Enter|Escape|Backspace|Delete|Tab|Alt|Shift|Meta|Control';
const NAME = new RegExp(`^(?:${ NAMED })$`, 'u');
const KEY = new RegExp(`^(?:.|Arrow\\w*|Key[A-Z]|${ NAMED })$`, 'u');
/** a sign, a name, or a letter where a hint puts one: `tick (s)`, `press j` */
const HINT =
  /[⌘⇧⌥⏎⌫]|\b(?:Enter|Esc|esc)\b|\b[Ss]hift \w\b|(?<!\w)\((?:\S|shift \S)\)|\bpress [^\sa](?: |$)/u;

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value;
const textOf = (node: unknown) =>
  isNode(node) && node.type === 'Literal' && typeof node.value === 'string'
    ? node.value
    : undefined;
/** what holds the key of a press: `key`, `event.key`, `letterOf(event)` */
const isKeyRead = (node: unknown): boolean => {
  if (!isNode(node)) return false;
  if (node.type === 'TSAsExpression') return isKeyRead(node.expression);
  if (node.type === 'Identifier') return node.name === 'key';
  if (node.type === 'CallExpression')
    return isNode(node.callee) && node.callee.name === 'letterOf';

  return (
    node.type === 'MemberExpression' &&
    node.computed === false &&
    isNode(node.property) &&
    (node.property.name === 'key' || node.property.name === 'code')
  );
};

/** the same, and surely of a press: many a thing in a list has a `key` too */
const isPressRead = (node: unknown): boolean => {
  if (!isKeyRead(node) || !isNode(node)) return false;
  if (node.type === 'TSAsExpression') return isPressRead(node.expression);

  return (
    node.type !== 'MemberExpression' ||
    (isNode(node.object) &&
      [ 'event', 'press', 'said' ].includes(String(node.object.name)))
  );
};

const isWritten = (node: Node) => {
  if (node.type === 'SwitchStatement')
    return (
      isKeyRead(node.discriminant) &&
      (node.cases as Node[]).some(({ test }) => KEY.test(textOf(test) ?? ''))
    );
  if (node.type === 'BinaryExpression')
    return [
      [ node.left, node.right ],
      [ node.right, node.left ],
    ].some(([ one, other ]) => isKeyRead(one) && KEY.test(textOf(other) ?? ''));
  if (node.type === 'CallExpression') {
    const { arguments: given, callee } = node;
    if (!isNode(callee) || !isNode(callee.property) || !Array.isArray(given))
      return false;

    if (callee.property.name === 'has')
      return given.some((one) => isPressRead(one) && one.type !== 'Identifier');

    return [ 'includes', 'test' ].includes(String(callee.property.name))
      ? given.some(isPressRead)
      : callee.property.name === 'startsWith' &&
          isKeyRead(callee.object) &&
          /^(?:Arrow|Key)/u.test(textOf(given[ 0 ]) ?? '');
  }
  if (node.type === 'MemberExpression')
    return node.computed === true && isPressRead(node.property);
  if (node.type === 'JSXOpeningElement')
    return isNode(node.name) && node.name.name === 'Kbd';
  const words =
    node.type === 'TemplateElement'
      ? (node.value as { cooked: string }).cooked
      : node.type === 'JSXText'
        ? String(node.value)
        : textOf(node);

  return words !== undefined && (NAME.test(words) || HINT.test(words));
};

const writtenIn = (file: string, text: string) => {
  const found: string[] = [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!isNode(value)) return;
    if (isWritten(value)) {
      found.push(text.slice(value.start, value.end).replaceAll(/\s+/gu, ' '));

      return;
    }

    for (const child of Object.values(value)) walk(child);
  };
  walk(parseSync(file, text).program);

  return found;
};

it('no key and no hint is written outside the table', () => {
  const files = globSync('src/**/*.{ts,tsx}', { cwd: app })
    .filter((file) => !/^src\/keys\/|\.test\./u.test(file))
    .toSorted();
  const found = files
    .map(
      (file) =>
        [ file, writtenIn(file, readFileSync(join(app, file), 'utf8')) ] as const,
    )
    .filter(([ , keys ]) => keys.length > 0);

  expect(Object.fromEntries(found)).toEqual(KEPT);
});

it.each([
  "if (event.key === 'c') open();",
  "if ('j' === key) open();",
  "if (letterOf(event) !== 'z') return;",
  "if ([ 'a', 'b' ].includes(event.key)) open();",
  "if (key.startsWith('Arrow')) walk();",
  'const act = ACTS[ event.key ];',
  "switch (event.key) { case 'c': open(); }",
  'if (/^[cj]$/u.test(key)) open();',
  "if (new Set([ 'c' ]).has(event.key)) open();",
  "const press = 'Enter';",
  "const one = <a title = 'tools (t)' />;",
  `const one = <a title = { \`undo \${ what } (⌘Z)\` } />;`,
  'const one = <p>Esc lets it go</p>;',
  'const one = <p>press <Kbd>{ letter }</Kbd></p>;',
])('%s is found', (code) => {
  expect(writtenIn('one.tsx', code)).toHaveLength(1);
});

it.each([
  "if (isKeyOf(event, 'comment')) open();",
  "if (one.key === 'round 2') open();",
  `const one = <a title = { \`undo (\${ hintOf('undo') })\` } />;`,
  'const one = <p>press it to enter a name</p>;',
  'const one = <p>press a row to open its comment(s)</p>;',
  'if (landed.includes(draft.key)) drop(texts[ draft.key ]);',
  '// Enter saves it',
])('%s is none', (code) => {
  expect(writtenIn('one.tsx', code)).toEqual([]);
});

type Node = { end: number; start: number; type: string } & Record<
  string,
  unknown
>;
