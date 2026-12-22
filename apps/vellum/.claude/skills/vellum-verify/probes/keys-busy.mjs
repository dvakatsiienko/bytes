// keys-busy.mjs <cdp url> <port> <busy ms> <key…> — real key presses that all land while the open page is busy, so none is
// drawn before the next: `2 Enter` must tick option 2
const [ cdpUrl, port, busy, ...keys ] = process.argv.slice(2);
if (!(cdpUrl && port && busy && keys.length > 0)) {
  console.error('keys-busy: <cdp url> <port> <busy ms> <key…>');
  process.exit(2);
}
const debugPort = new URL(cdpUrl).port;
const pages = await (await fetch(`http://127.0.0.1:${ debugPort }/json`)).json();
const page = pages.find(
  (p) => p.type === 'page' && p.url.includes(`localhost:${ port }`),
);
if (!page) {
  console.error(`keys-busy: no page on localhost:${ port }`);
  process.exit(2);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => {
  ws.addEventListener('open', resolve);
});
let id = 0;
const waiting = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  waiting.get(message.id)?.(message.result);
});
const send = (method, params) =>
  new Promise((resolve) => {
    waiting.set(++id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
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
ws.close();
