// pinch.mjs <cdp url> <port> <target scale> — pinches over the surface toward a zoom through
// chrome's real input path (CDP Input.dispatchMouseEvent, ctrl = a pinch), never a page script
import { connect } from './chrome.mjs';

const [ cdpUrl, port, targetArg ] = process.argv.slice(2);
const target = Number(targetArg);
if (!(cdpUrl && port && target > 0)) {
  console.error('pinch: <cdp url> <port> <target scale>');
  process.exit(2);
}
const { close, send } = await connect(cdpUrl, (url) =>
  url.includes(`localhost:${ port }`),
);
const scaleNow = async () =>
  Number(
    (
      await send('Runtime.evaluate', {
        expression:
          "getComputedStyle(document.querySelector('[data-screen]').parentElement).getPropertyValue('--zoom')",
        returnByValue: true,
      })
    ).result.value,
  );
// a pinch of px multiplies by 2^(-px / 100), in steps of 10 px
let scale = await scaleNow();

for (
  let step = 0;
  step < 200 && Math.abs(Math.log2(target / scale)) > 0.02;
  step += 1
) {
  const px = Math.max(-10, Math.min(10, -100 * Math.log2(target / scale)));
  // each pinch reads the scale the previous one left
  await send('Input.dispatchMouseEvent', {
    deltaX:    0,
    deltaY:    px,
    modifiers: 2,
    type:      'mouseWheel',
    x:         360,
    y:         300,
  });
  scale = await scaleNow();
}
console.log(scale.toFixed(3));
close();
