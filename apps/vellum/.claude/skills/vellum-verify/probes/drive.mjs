// the hands of a probe: a real browser on one job of a private server, and its checks, one `✅` or `🐞` line each
import { execFileSync, spawn } from 'node:child_process';
import { basename, dirname, join } from 'node:path';

export const app = join(import.meta.dirname, '../../../..');

/** a real picture, of one pixel */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export const drive = (port, job, session) => {
  const url = `http://localhost:${ port }`;
  const page = `${ url }/${ basename(job) }`;

  const browser = 'agent-browser';
  const ab = (...args) =>
    execFileSync(browser, [ '--session', session, ...args ], {
      encoding: 'utf8',
    }).trim();
  const js = (read, ...given) => {
    const input = `(() => JSON.stringify((${ read })(...${ JSON.stringify(given) }) ?? null))()`;
    const said = execFileSync(
      browser,
      [ '--session', session, 'eval', '--stdin' ],
      { encoding: 'utf8', input },
    );
    const value = JSON.parse(said);

    return typeof value === 'string' ? JSON.parse(value) : value;
  };
  /** the same inside a board: it has no origin, so the page can't look in, and the browser can */
  const inBoard = (frame, read, ...given) => {
    ab('frame', frame);
    try {
      return js(read, ...given);
    } finally {
      ab('frame', 'main');
    }
  };
  const rest = (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  /** the value once it is as wanted, or the last one after so long */
  const until = async (read, isWanted, forMs = 5000) => {
    for (let tries = 0; tries < forMs / 200; tries += 1) {
      const value = await read();
      if (isWanted(value)) return value;
      await rest(200);
    }

    return read();
  };
  const view = async () =>
    (await fetch(`${ url }/api/jobs/${ basename(job) }`)).json();
  const write = async (call, body) =>
    (
      await fetch(`${ url }/api/jobs/${ basename(job) }/${ call }`, {
        body:    JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method:  'POST',
      })
    ).json();
  const press = ([ x, y ]) => {
    ab('mouse', 'move', String(x), String(y));
    ab('mouse', 'down');
    ab('mouse', 'up');
  };
  const button = (words) =>
    js((text) => {
      const found = [ ...document.querySelectorAll('button') ].find((one) => {
        // the key drawn on a button is none of its words
        const words = [ ...one.childNodes ]
          .filter(({ nodeName }) => nodeName !== 'KBD')
          .map(({ textContent }) => textContent)
          .join('')
          .trim();

        return (
          (text === 'send …'
            ? words.startsWith('send ')
            : words === text || one.getAttribute('aria-label') === text) &&
          !one.disabled &&
          // the same tool stands in the bar and beside it, one of them at a time
          one.offsetParent !== null
        );
      });
      if (!found) return null;
      const { height, width, x, y } = found.getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }, words);
  const pressButton = async (words) => {
    const at = await until(
      () => button(words),
      (found) => found !== null,
    );
    if (at) press(at);

    return at !== null;
  };
  const key = (name) =>
    js((pressed) => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:  true,
          key:      pressed.replace('⇧', ''),
          shiftKey: pressed.startsWith('⇧'),
        }),
      );
    }, name);
  const type = (words) => ab('keyboard', 'type', words);
  /** as if he pasted: words, and a small picture under each name */
  const paste = (words, ...names) =>
    js(
      (text, given, bytes) => {
        const data = new DataTransfer();
        if (text !== '') data.setData('text/plain', text);

        for (const name of given)
          data.items.add(
            new File(
              [ Uint8Array.from(atob(bytes), (one) => one.charCodeAt()) ],
              name,
              {
                type: 'image/png',
              },
            ),
          );
        document.activeElement.dispatchEvent(
          new ClipboardEvent('paste', {
            bubbles:       true,
            cancelable:    true,
            clipboardData: data,
          }),
        );
      },
      words,
      names,
      PNG.toString('base64'),
    );
  const panel = () => js(() => document.querySelector('aside').innerText);
  let fails = 0;
  let checks = 0;
  const check = (name, isRight, ...seen) => {
    checks += 1;
    if (!isRight) fails += 1;
    console.log(
      isRight
        ? `✅ ${ name }`
        : `🐞 ${ name } — ${ JSON.stringify(seen).slice(0, 3000) }`,
    );
  };

  /** a move inside the page, the way a link makes one */
  const move = (to) =>
    js(
      (path) => {
        history.pushState(null, '', path);
        dispatchEvent(new PopStateEvent('popstate'));
      },
      `/${ basename(job) }${ to }`,
    );
  /** the server again, on its port; gives its pid */
  const serve = () => {
    const child = spawn('node', [ 'server/main.ts' ], {
      cwd:      app,
      detached: true,
      env:      { ...process.env, PORT: port, VELLUM_JOBS: dirname(job) },
      stdio:    'ignore',
    });
    child.unref();

    return child.pid;
  };
  const tally = (name) => {
    console.log(`${ name }: ${ checks - fails } ✅ · ${ fails } 🐞`);
    process.exit(fails > 0 ? 1 : 0);
  };

  return {
    ab,
    button,
    check,
    inBoard,
    js,
    key,
    move,
    page,
    panel,
    paste,
    press,
    pressButton,
    rest,
    serve,
    tally,
    type,
    until,
    view,
    write,
  };
};
