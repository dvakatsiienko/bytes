// minimap.mjs <cdp url> <port> — real mouse presses on the minimap of the open page: its middle and four corners, with
// a still hand and one that shakes 2 px, then one drag. Prints the clicks, the worst miss of the view's centre in % of
// the view, and how the drag moved it: `clicks=10 worst=0% drag=0.98 0.97 zoom kept`
const [ cdpUrl, port ] = process.argv.slice(2);
if (!(cdpUrl && port)) {
  console.error('minimap: <cdp url> <port>');
  process.exit(2);
}
const debugPort = new URL(cdpUrl).port;
const pages = await (await fetch(`http://127.0.0.1:${ debugPort }/json`)).json();
const page = pages.find(
  (p) => p.type === 'page' && p.url.includes(`localhost:${ port }`),
);
if (!page) {
  console.error(`minimap: no page on localhost:${ port }`);
  process.exit(2);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => {
  ws.addEventListener('open', resolve);
});
let id = 0;
const send = (method, params) =>
  new Promise((resolve) => {
    id += 1;
    const mine = id;
    const onMessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== mine) return;
      ws.removeEventListener('message', onMessage);
      resolve(message.result);
    };
    ws.addEventListener('message', onMessage);
    ws.send(JSON.stringify({ id: mine, method, params }));
  });
// the map draws the canvas small, so its picture tells the scale; the canvas's own box tells the view
const look = async () => {
  const { result } = await send('Runtime.evaluate', {
    expression: `(() => {
      const view = document.querySelector('.loupe-surface');
      const map = document.querySelector('.rzpp-mini-map').getBoundingClientRect();
      const picture = document.querySelector('.rzpp-minimap-wrapper');
      const small = picture.getBoundingClientRect();
      const width = picture.offsetWidth;
      const canvas = [...view.querySelectorAll('.relative')].find((e) => e.offsetWidth === width).getBoundingClientRect();
      const box = view.getBoundingClientRect();
      const zoom = canvas.width / width;
      return {
        centre: [(box.x + box.width / 2 - canvas.x) / zoom, (box.y + box.height / 2 - canvas.y) / zoom],
        map: { h: map.height, w: map.width, x: map.x, y: map.y },
        mapScale: small.width / width,
        origin: [small.x, small.y],
        view: [box.width / zoom, box.height / zoom],
        zoom,
      };
    })()`,
    returnByValue: true,
  });

  return result.value;
};
const mouse = (type, x, y, isDown) =>
  send('Input.dispatchMouseEvent', {
    button:     type === 'mouseMoved' ? 'none' : 'left',
    buttons:    isDown ? 1 : 0,
    clickCount: type === 'mouseMoved' ? 0 : 1,
    type,
    x,
    y,
  });
const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 450);
  });

let worst = 0;
let clicks = 0;
const start = await look();

for (const shake of [ 0, 2 ])
  for (const [ fx, fy ] of [
    [ 0.5, 0.5 ],
    [ 0.08, 0.1 ],
    [ 0.92, 0.1 ],
    [ 0.08, 0.9 ],
    [ 0.92, 0.9 ],
  ]) {
    const before = await look();
    const x = before.map.x + before.map.w * fx;
    const y = before.map.y + before.map.h * fy;
    await mouse('mouseMoved', x, y, false);
    await mouse('mousePressed', x, y, true);
    if (shake) await mouse('mouseMoved', x + shake, y, true);
    await mouse('mouseReleased', x + shake, y, false);
    await settle();
    const after = await look();
    const spot = [ x, y ].map(
      (at, axis) => (at - before.origin[ axis ]) / before.mapScale,
    );
    clicks += 1;

    for (const axis of [ 0, 1 ])
      worst = Math.max(
        worst,
        (Math.abs(after.centre[ axis ] - spot[ axis ]) / after.view[ axis ]) * 100,
      );
  }

// a drag from the middle, 30 px right and 20 px down, moves the view by the same way on the canvas
const before = await look();
const from = [ before.map.x + before.map.w / 2, before.map.y + before.map.h / 2 ];
await mouse('mouseMoved', ...from, false);
await mouse('mousePressed', ...from, true);

for (let step = 1; step <= 10; step += 1)
  await mouse('mouseMoved', from[ 0 ] + step * 3, from[ 1 ] + step * 2, true);

await mouse('mouseReleased', from[ 0 ] + 30, from[ 1 ] + 20, false);
await settle();
const after = await look();
const drag = [ 30, 20 ].map((px, axis) =>
  ((after.centre[ axis ] - before.centre[ axis ]) / (px / before.mapScale)).toFixed(
    2,
  ),
);
console.log(
  `clicks=${ clicks } worst=${ worst.toFixed(1) }% drag=${ drag.join(' ') } zoom ${ Math.abs(after.zoom - start.zoom) < 0.001 ? 'kept' : 'changed' }`,
);
ws.close();
