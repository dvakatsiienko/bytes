/**
 * One hand on the page in a browser that `drive` opened, by chrome's own input: a drag, a double press, a second button and a key
 * that is held, none of which a single call of the browser's command can make. A call takes a millisecond or two.
 */
export const handOn = async (ab, url) => {
  const pages = await (
    await fetch(`http://127.0.0.1:${ new URL(ab('get', 'cdp-url')).port }/json`)
  ).json();
  const page = pages.find(
    (one) => one.type === 'page' && one.url.startsWith(url),
  );
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => {
    socket.addEventListener('open', resolve);
  });
  let id = 0;
  const waits = new Map();
  socket.addEventListener('message', ({ data }) => {
    const said = JSON.parse(data);
    waits.get(said.id)?.(said.result ?? said.error);
    waits.delete(said.id);
  });
  const send = (method, given = {}) =>
    new Promise((resolve) => {
      id += 1;
      waits.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params: given }));
    });
  const js = async (read, ...given) => {
    const { exceptionDetails, result } = await send('Runtime.evaluate', {
      awaitPromise:  true,
      expression:    `(${ read })(...${ JSON.stringify(given) })`,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description);

    return result.value;
  };
  const frame = () =>
    js(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
  const mouse = (type, [ x, y ], more = {}) =>
    send('Input.dispatchMouseEvent', {
      button:     'left',
      buttons:    type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
      type,
      x,
      y,
      ...more,
    });
  /** `type`: keyDown or keyUp; `modifiers`: 1 ⌥, 4 ⌘, 8 ⇧ */
  const key = (type, name, modifiers = 0, more = {}) =>
    send('Input.dispatchKeyEvent', {
      code:                  name,
      key:                   name,
      modifiers,
      type,
      windowsVirtualKeyCode: CODES[ name ] ?? 0,
      ...more,
    });
  let at = [ 0, 0 ];
  const down = async (place, clickCount = 1) => {
    at = place;
    await mouse('mouseMoved', place, { button: 'none', buttons: 0 });
    await mouse('mousePressed', place, { clickCount });
  };
  /** in so many steps, a frame each */
  const go = async (place, steps = 6) => {
    const from = at;

    for (let step = 1; step <= steps; step += 1) {
      at = from.map((one, axis) => one + ((place[ axis ] - one) * step) / steps);
      await mouse('mouseMoved', at);
      await frame();
    }
  };
  const up = (clickCount = 1) => mouse('mouseReleased', at, { clickCount });

  return {
    send,
    close: () => socket.close(),
    down,
    drag:  async (from, to, steps) => {
      await down(from);
      await go(to, steps);
      await up();
    },
    frame,
    go,
    js,
    /** an arrow key held for so many steps of the grid: how far a repeat goes is by the clock, so the page's stands still meanwhile */
    hold: async (name, modifiers = 0, times = 1) => {
      await js(() => {
        const now = performance.now();
        performance.now = () => now;
      });

      for (let count = 0; count < times; count += 1)
        await key('keyDown', name, modifiers, { autoRepeat: count > 0 });
      await js(() => {
        delete performance.now;
      });
    },
    /** nothing he does reaches the server until it is over; what he pressed goes then */
    isAway: async (offline) => {
      await send('Network.enable');
      await send('Network.emulateNetworkConditions', {
        downloadThroughput: -1,
        latency:            0,
        offline,
        uploadThroughput:   -1,
      });
    },
    key,
    mouse,
    /** into the line that has the focus */
    type:  (text) => send('Input.insertText', { text }),
    up,
    wheel: (deltaX, deltaY, modifiers = 0) =>
      send('Input.dispatchMouseEvent', {
        deltaX,
        deltaY,
        modifiers,
        type: 'mouseWheel',
        x:    at[ 0 ],
        y:    at[ 1 ],
      }),
  };
};
const CODES = {
  Alt:        18,
  ArrowDown:  40,
  ArrowLeft:  37,
  ArrowRight: 39,
  ArrowUp:    38,
  Backspace:  8,
  '.':        190,
  Enter:      13,
  Escape:     27,
  Shift:      16,
  Tab:        9,
};
