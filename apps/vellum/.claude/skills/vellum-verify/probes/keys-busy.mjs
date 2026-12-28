// keys-busy.mjs <cdp url> <port> <busy ms> <key…> — real key presses that all land while the open page is busy, so none is
// drawn before the next: `2 Enter` must tick option 2
import { connect } from './chrome.mjs';

const [ cdpUrl, port, busy, ...keys ] = process.argv.slice(2);
if (!(cdpUrl && port && busy && keys.length > 0)) {
  console.error('keys-busy: <cdp url> <port> <busy ms> <key…>');
  process.exit(2);
}
const { close, send } = await connect(cdpUrl, (url) =>
  url.includes(`localhost:${ port }`),
);
const codeOf = (key) => {
  if (key === 'Enter')
    return { code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 };
  const isDigit = /^\d$/u.test(key);

  return {
    code:                  isDigit ? `Digit${ key }` : `Key${ key.toUpperCase() }`,
    text:                  key,
    windowsVirtualKeyCode: key.toUpperCase().codePointAt(0),
  };
};
await send('Runtime.evaluate', {
  expression: `setTimeout(() => { const from = performance.now(); while (performance.now() - from < ${ busy }); }, 0); 0`,
});
await Promise.all(
  keys.flatMap((key) =>
    [ 'keyDown', 'keyUp' ].map((type) =>
      send('Input.dispatchKeyEvent', { key, type, ...codeOf(key) }),
    ),
  ),
);
close();
