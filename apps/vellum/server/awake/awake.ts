import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

import { ESC_FROM_BOARD } from '../../wire/index.ts';
import { isInside } from '../inside.ts';
import type { FoundBoard } from './find-board.ts';

/**
 * A board that runs on a canvas. Its script is somebody's, and the drawing that
 * names it comes with a branch, so it never runs as vellum: it is served under
 * a key made for one wake, and each answer says that it has no origin of its
 * own and what little it may load. A key dies with its wake.
 */
export const openAwake = (runtime: string) => {
  const awake = new Map<string, FoundBoard>();

  return {
    /** a file of the folder the board lies in; undefined for a key that is dead and for a path out of the folder */
    fileOf: (key: string, path: string) => {
      const board = awake.get(key);
      if (!board) return undefined;
      // every board loads the canvas runtime as ./support.js
      if (path === 'support.js') return runtime;
      const file = resolve(board.dir, `.${ sep }${ path }`);

      return isInside(board.dir, file) ? file : undefined;
    },
    sleep: (key: string) => awake.delete(key),
    /** the key it is served under */
    wake:  (board: FoundBoard) => {
      const key = randomUUID();
      awake.set(key, board);

      // a page that died never says that its board sleeps
      for (const old of [ ...awake.keys() ].slice(0, -MOST_AWAKE))
        awake.delete(old);

      return key;
    },
  };
};

/** what each answer under a key says: `host` is the server's own, checked before */
export const lockOf = (host: string, key: string, runtime: string) => {
  const own = `http://${ host }/awake/${ key }/`;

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
    'x-content-type-options': 'nosniff',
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

/** a board as a frame gets it: the keys are the board's while it is awake, so the page hears Esc from it by this line alone */
export const withEsc = (html: string, host: string) => {
  const line = `<script>addEventListener('keydown',(e)=>{if(e.key==='Escape'&&!e.isComposing)parent.postMessage('${ ESC_FROM_BOARD }','http://${ host }')},true)</script>`;
  const head = /<head[^>]*>/iu.exec(html) ?? /^\s*<!doctype[^>]*>/iu.exec(html);
  const at = head ? head.index + head[ 0 ].length : 0;

  return `${ html.slice(0, at) }${ line }${ html.slice(at) }`;
};

const MOST_AWAKE = 50;
