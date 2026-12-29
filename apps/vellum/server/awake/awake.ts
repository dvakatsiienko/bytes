import { randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

import { DRAWN_IN_SCREEN, ESC_FROM_SCREEN } from '../../wire/index.ts';
import { isInside } from '../inside.ts';
import type { FoundScreen } from './find-screen.ts';

/**
 * A screen that runs on a blueprint. Its script is somebody's, and the drawing that
 * names it comes with a branch, so it never runs as vellum: it is served under
 * a key made for one wake, and each answer says that it has no origin of its
 * own and what little it may load. A key dies with its wake.
 */
export const openAwake = (runtime: string) => {
  const awake = new Map<string, Woken>();

  return {
    /** a file of the folder the screen lies in; undefined for a key that is dead and for a path out of the folder */
    fileOf: (key: string, path: string) => {
      const woken = awake.get(key);
      if (!woken) return undefined;
      const { asked, screen } = woken;
      // every screen loads the canvas runtime as ./support.js
      const file =
        path === 'support.js' ? runtime : resolve(screen.dir, `.${ sep }${ path }`);
      if (file !== runtime && !isInside(screen.dir, file)) return undefined;
      // before it is read, so a save in between counts as one that came later
      if (!asked.has(file)) asked.set(file, stampOf(file));

      return file;
    },
    /** the screen under a key, for the page a picture of it is taken in */
    screenOf: (key: string) => awake.get(key)?.screen,
    /** every file it asked for, the ones that are not there too, each as it was then */
    sleep:    (key: string): Asked => {
      const asked = awake.get(key)?.asked ?? new Map();
      awake.delete(key);

      return asked;
    },
    /** the key it is served under */
    wake: (screen: FoundScreen) => {
      const key = randomUUID();
      awake.set(key, { asked: new Map(), screen });

      // a page that died never says that its screen sleeps
      for (const old of [ ...awake.keys() ].slice(0, -MOST_AWAKE))
        awake.delete(old);

      return key;
    },
  };
};

/** changes with each save; '' for a file that is not there, or that nobody can look at: a link that leads to itself */
export const stampOf = (file: string) => {
  try {
    const { mtimeMs, size } = statSync(file);

    return `${ mtimeMs } ${ size }`;
  } catch {
    return '';
  }
};

/** what each answer says that a screen's page or a file of it gets: `host` is the server's own, checked before, and `files` the path that screen's files lie under */
export const lockOf = (host: string, files: string, runtime: string) => {
  const own = `http://${ host }${ files }`;

  return {
    // it has no origin, so to load its own files is a call from somewhere else
    'access-control-allow-origin': '*',
    'content-security-policy':     [
      'sandbox allow-scripts',
      "default-src 'none'",
      `script-src 'unsafe-inline' 'unsafe-eval' blob: ${ [ own, ...scriptsOf(runtime) ].join(' ') }`,
      `style-src 'unsafe-inline' ${ own } https://fonts.googleapis.com/css2`,
      `font-src data: ${ own } https://fonts.gstatic.com/`,
      `img-src data: blob: ${ own }`,
      `media-src data: blob: ${ own }`,
      `connect-src ${ own }`,
      "form-action 'none'",
      "base-uri 'none'",
      `frame-ancestors http://${ host }`,
    ].join('; '),
    'referrer-policy':        'no-referrer',
    'x-dns-prefetch-control': 'off',
    'x-content-type-options': 'nosniff',
  };
};

/**
 * The same in a tab, where the address is of another name than vellum's: that
 * keeps it out, so it may have an origin, and a try page can hold screens of its
 * folder and reach into them.
 */
export const tabLockOf = (host: string, files: string, runtime: string) => {
  const lock = lockOf(host, files, runtime);

  return {
    ...lock,
    'access-control-allow-origin': `http://${ host }`,
    'content-security-policy':     lock[ 'content-security-policy' ].replace(
      'sandbox allow-scripts',
      `frame-src http://${ host }${ files }`,
    ),
  };
};

/** the runtime's own scripts by their whole address, read from it, so a newer runtime brings its newer list */
const scriptsOf = (runtime: string) => {
  try {
    return new Set(readFileSync(runtime, 'utf8').match(fromCdn));
  } catch {
    // no runtime: the answer for it says so
    return new Set<string>();
  }
};

const fromCdn = /https:\/\/cdn\.jsdelivr\.net\/npm\/[\w@./-]+\.js/gu;

/** a screen as a frame on a blueprint gets it */
export const withOurLine = (html: string, host: string) =>
  withScript(
    html,
    `<script>(${ inScreen.toString() })(${ JSON.stringify([ `http://${ host }`, ESC_FROM_SCREEN, DRAWN_IN_SCREEN ]) })</script>`,
  );

/** one script of ours goes first, in the copy that is served and never in the file */
export const withScript = (html: string, script: string) => {
  // right behind the doctype: anything that looks like a `<head>` may stand in a comment
  const at = beforeHtml.exec(html)?.[ 0 ].length ?? 0;

  return `${ html.slice(0, at) }${ script }${ html.slice(at) }`;
};

// each comment ends at its first end, else a row of them is tried in every way there is
const beforeHtml = /^(?:\s|<!--(?:(?!-->).)*-->)*<!doctype[^>]*>/isu;

/** runs in the screen. The page can't look in, so it is told: Esc was pressed, and the screen has its fonts and moves no more */
const inScreen = ([ page = '', esc = '', drawn = '' ]: string[]) => {
  addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && !event.isComposing)
        parent.postMessage(esc, page);
    },
    true,
  );

  // a file dropped on it would lead the frame, or the browser, to that file
  for (const kind of [ 'dragover', 'drop' ] as const)
    addEventListener(
      kind,
      (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'none';
      },
      true,
    );
  addEventListener('load', async () => {
    const until = performance.now() + 4000;
    let changed = performance.now();
    const changes = new MutationObserver(() => {
      changed = performance.now();
    });
    changes.observe(document, {
      attributes:    true,
      characterData: true,
      childList:     true,
      subtree:       true,
    });

    do {
      await new Promise((resolveIt) => {
        setTimeout(resolveIt, 100);
      });
      await document.fonts.ready;
    } while (performance.now() - changed < 300 && performance.now() < until);
    changes.disconnect();
    parent.postMessage(drawn, page);
  });
};

/** the page a picture of a screen is taken in: the screen in its frame, and nothing else */
export const pictureStage = (
  host: string,
  key: string,
  { file, h, w }: FoundScreen,
) => ({
  headers: {
    'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src http://${ host }/awake/${ key }/; frame-ancestors 'none'`,
  },
  html: `<!doctype html><style>*{margin:0;border:0;display:block}style,script,head{display:none}body{overflow:hidden}</style>
<iframe sandbox="allow-scripts" src="${ encodeURIComponent(file) }" width="${ w }" height="${ h }"></iframe>
<script>const done=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{document.body.dataset.screen='drawn'}));
addEventListener('message',({data,source})=>{if(data==='${ DRAWN_IN_SCREEN }'&&source===frames[0])done()});
setTimeout(done,${ LONGEST_MS })</script>`,
});
/** one that never stops loading is taken as it is by then */
const LONGEST_MS = 8000;

/** each file, and its stamp when it was first asked for */
export type Asked = ReadonlyMap<string, string>;

interface Woken {
  asked:  Map<string, string>;
  screen: FoundScreen;
}

const MOST_AWAKE = 50;
