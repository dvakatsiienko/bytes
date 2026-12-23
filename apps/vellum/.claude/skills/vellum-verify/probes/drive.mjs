// the hands of a probe: a real browser on one job of a private server, and its checks, one `✅` or `🐞` line each
import { execFileSync, spawn } from 'node:child_process';
import { basename, dirname, join } from 'node:path';

export const app = join(import.meta.dirname, '../../../..');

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
  const rest = (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  /** the value once it is as wanted, or the last one after 5 s */
  const until = async (read, isWanted) => {
    for (let tries = 0; tries < 25; tries += 1) {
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
          (text === 'send …' ? words.startsWith('send ') : words === text) &&
          !one.disabled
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
        new KeyboardEvent('keydown', { bubbles: true, key: pressed }),
      );
    }, name);
  const type = (words) => ab('keyboard', 'type', words);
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
    js,
    key,
    move,
    page,
    panel,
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
