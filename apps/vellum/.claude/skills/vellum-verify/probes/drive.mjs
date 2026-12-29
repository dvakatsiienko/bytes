// the hands of a probe: a real browser on one design of a private server, and its checks, one `✅` or `🐞` line each
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';

export const app = join(import.meta.dirname, '../../../..');

/** a real picture, of one pixel */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** what the kit gave a check of the lens: the part, one of `parts`, and its private design, server and browser */
export const fromKit = (...parts) => {
  const [ , file, part, port, design, pid, session, ...more ] = process.argv;
  if (parts.includes(part) && port && design && pid && session)
    return { design, more, part, pid: Number(pid), port, session };
  console.error(
    `${ basename(file, '.mjs') }: ${ parts.join('|') } <port> <design> <pid> <session>`,
  );

  return process.exit(2);
};

export const drive = (port, design, session) => {
  const url = `http://localhost:${ port }`;
  const page = `${ url }/${ basename(design) }`;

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
  /** the same inside a screen: it has no origin, so the page can't look in, and the browser can */
  const inScreen = (frame, read, ...given) => {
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
    (await fetch(`${ url }/api/designs/${ basename(design) }`)).json();
  const write = async (call, body) =>
    (
      await fetch(`${ url }/api/designs/${ basename(design) }/${ call }`, {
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
      `/${ basename(design) }${ to }`,
    );
  /** the server again, on its port; gives its pid */
  const serve = () => {
    const child = spawn('node', [ 'server/main.ts' ], {
      cwd:      app,
      detached: true,
      env:      { ...process.env, PORT: port, VELLUM_DESIGNS: dirname(design) },
      stdio:    'ignore',
    });
    child.unref();

    return child.pid;
  };
  const isUp = () =>
    fetch(`${ url }/api/health`).then(
      () => true,
      () => false,
    );
  /** the ids of the browser's tabs */
  const tabs = () => {
    const { data, tabs: bare } = JSON.parse(ab('tab', 'list', '--json'));

    return (data?.tabs ?? bare).map(({ tabId }) => tabId);
  };
  /** the command, on this server */
  const forCommand = () => ({
    cwd: app,
    env: { ...process.env, VELLUM_DESIGNS: dirname(design), VELLUM_URL: url },
  });
  const vellum = (args, input) => {
    const { status, stderr, stdout } = spawnSync(
      'node',
      [ 'cli/vellum.ts', ...args ],
      { ...forCommand(), encoding: 'utf8', input },
    );

    return { code: status, err: stderr, out: stdout, said: stdout + stderr };
  };
  /** the same where it has to work: a refusal ends the check */
  const vellumOrThrow = (args, input) => {
    const ran = vellum(args, input);
    if (ran.code !== 0)
      throw new Error(
        `vellum ${ args.join(' ') }: exit ${ ran.code }, ${ ran.said }`,
      );

    return ran;
  };
  /** `vellum wait` beside the checks, and all it printed; each print goes to `onPrint` too */
  const startWait = (onPrint) => {
    const child = spawn(
      'node',
      [ 'cli/vellum.ts', 'wait', design ],
      forCommand(),
    );
    let said = '';
    child.stdout.on('data', (chunk) => {
      said += chunk;
      onPrint?.(chunk);
    });
    // SIGKILL: a frozen one never reads a softer signal
    const stop = () => child.kill('SIGKILL');
    process.once('exit', stop);

    return { freeze: () => child.kill('SIGSTOP'), said: () => said, stop };
  };
  const tally = (name) => {
    console.log(`${ name }: ${ checks - fails } ✅ · ${ fails } 🐞`);
    process.exit(fails > 0 ? 1 : 0);
  };

  return {
    ab,
    button,
    check,
    inScreen,
    isUp,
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
    tabs,
    tally,
    type,
    until,
    vellum,
    vellumOrThrow,
    startWait,
    view,
    write,
  };
};
