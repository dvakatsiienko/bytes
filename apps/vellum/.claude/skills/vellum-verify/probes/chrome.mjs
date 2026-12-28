/** chrome's own protocol on the page that `isHere` picks by its address: real input, which no script of a page can make */
export const connect = async (cdpUrl, isHere) => {
  const pages = await (
    await fetch(`http://127.0.0.1:${ new URL(cdpUrl).port }/json`)
  ).json();
  const page = pages.find((one) => one.type === 'page' && isHere(one.url));
  if (!page) throw new Error('no such page is open');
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

  return {
    close: () => socket.close(),
    send:  (method, params = {}) =>
      new Promise((resolve) => {
        id += 1;
        waits.set(id, resolve);
        socket.send(JSON.stringify({ id, method, params }));
      }),
  };
};
