// tab.mjs <cdp url> <port> <css selector> — real Tab presses through CDP Input until the focus lands on
// the selector (40 at most); prints the count. `agent-browser press` sends ~480 keydowns, so never that.
import { connect } from './chrome.mjs';

const [ cdpUrl, port, selector ] = process.argv.slice(2);
if (!(cdpUrl && port && selector)) {
  console.error('tab: <cdp url> <port> <css selector>');
  process.exit(2);
}
const { close, send } = await connect(cdpUrl, (url) =>
  url.includes(`localhost:${ port }`),
);
const isThere = async () =>
  (
    await send('Runtime.evaluate', {
      expression:    `document.activeElement?.matches(${ JSON.stringify(selector) }) ?? false`,
      returnByValue: true,
    })
  ).result.value;
const tab = { code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9 };
let count = 0;

// each press moves the focus the next check reads
while (count < 40 && !(await isThere())) {
  await send('Input.dispatchKeyEvent', { ...tab, type: 'keyDown' });
  await send('Input.dispatchKeyEvent', { ...tab, type: 'keyUp' });
  count += 1;
}
console.log((await isThere()) ? String(count) : 'missed');
close();
