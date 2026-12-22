// remembers which files a home's formatter and look gave back as they came, so the next run skips them.
// a file is skipped only while its own text and everything that decides how it is polished stay the same: the configs, the
// versions of the tools, the ignore files, and for Tailwind's class order the stylesheet with all it imports

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

const IMPORTED =
  /@(?:import|plugin|config|reference)\s+(?:url\()?["']([^"']+)["']/g;
const JS_CONFIGS = [ 'js', 'cjs', 'mjs', 'ts' ].map(
  (kind) => `tailwind.config.${ kind }`,
);

/** @returns null when nothing can be remembered safely: every file is then polished each time */
export function readCleanFiles({
  config,
  home,
  mode,
  rest,
}: Setup): CleanFiles | null {
  const folder = above(home, 'node_modules');
  const styles = stylesOf(home, config);

  if (!folder || !styles) return null;

  const setup = hashOf([
    JSON.stringify(config),
    ...settingsAbove(home),
    ...styles,
    ...rest,
  ]);
  const path = join(
    folder,
    '.cache/oxc-polish',
    `${ hashOf([ home, mode ]) }.json`,
  );
  const kept = readKept(path);
  const known = kept?.setup === setup ? kept.files : {};

  return {
    has: (name) =>
      known[ name ] !== undefined &&
      known[ name ] === hashOf([ readFileSync(join(home, name), 'utf8') ]),
    keep(texts) {
      const files = { ...known };

      for (const [ name, text ] of texts) files[ name ] = hashOf([ text ]);
      try {
        mkdirSync(dirname(path), { recursive: true });
        // whole or not at all: a hook in another thread may read it now
        const draft = `${ path }.${ process.pid }`;

        writeFileSync(draft, JSON.stringify({ files, setup }));
        renameSync(draft, path);
      } catch {
        // a folder that cannot be written costs the next run its speed, never this one its result
      }
    },
  };
}

/** a package's name and version, from where it is installed */
export const versionOf = (name: string, from: string) => {
  const { version } = JSON.parse(
    readFileSync(Bun.resolveSync(`${ name }/package.json`, from), 'utf8'),
  );

  return `${ name }@${ version }`;
};

function hashOf(parts: string[]) {
  const hasher = new Bun.CryptoHasher('sha256');

  // a length before each part: two parts never read as one other split
  for (const part of parts) hasher.update(`${ part.length }:${ part }`);

  return hasher.digest('hex');
}

function readKept(path: string): Kept | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function above(from: string, name: string) {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, name))) return join(dir, name);
    if (dirname(dir) === dir) return null;
  }
}

// the formatter and the look read these too
function settingsAbove(home: string) {
  const found: string[] = [];

  for (let dir = home; ; dir = dirname(dir)) {
    for (const name of [ '.editorconfig', '.eslintignore', '.prettierignore' ]) {
      const path = join(dir, name);

      if (existsSync(path)) found.push(path, readFileSync(path, 'utf8'));
    }
    if (dirname(dir) === dir) return found;
  }
}

/**
 * @returns the text of all that decides the order of Tailwind's classes: its own version, then the stylesheet and what
 * it imports. null when that cannot be read whole; a config or a plugin in js may import anything, so it counts as such
 */
function stylesOf(home: string, { sortTailwindcss: sorting }: Setup[ 'config' ]) {
  if (!sorting) return [];
  const { config = undefined, stylesheet = undefined } =
    typeof sorting === 'object' ? sorting : {};
  const isConfigFound = JS_CONFIGS.some((name) => above(home, name));

  if (config || (!stylesheet && isConfigFound)) return null;
  const left = stylesheet ? [ join(home, stylesheet) ] : [];
  const texts = new Map<string, string>();

  try {
    texts.set('tailwindcss', installedTailwind(home));

    for (const path of left) {
      if (texts.has(path)) continue;
      const text = readFileSync(path, 'utf8');
      const isInstalled = path.includes('/node_modules/');
      const manifest = isInstalled
        ? above(dirname(path), 'package.json')
        : null;

      texts.set(path, text + (manifest ? readFileSync(manifest, 'utf8') : ''));
      if (!path.endsWith('.css')) {
        if (isInstalled) continue;

        return null;
      }

      for (const [ , name = '' ] of text.matchAll(IMPORTED))
        if (!/^(https?:)?\/\//.test(name))
          left.push(styleAt(name, dirname(path)));
    }
  } catch {
    return null;
  }

  return [ ...texts ].flat();
}

function installedTailwind(home: string) {
  try {
    return versionOf('tailwindcss', home);
  } catch {
    // none here: the formatter brings its own, and its version counts already
    return 'none';
  }
}

// a stylesheet's import may leave out `./`, and a package names its css under `style`
function styleAt(name: string, from: string) {
  const beside = join(from, name);

  if (existsSync(beside)) return beside;
  if (name === 'tailwindcss')
    return Bun.resolveSync('tailwindcss/index.css', from);

  return Bun.resolveSync(name, from);
}

interface Setup {
  /** the formatter's options for this home */
  config: {
    sortTailwindcss?: boolean | { config?: string; stylesheet?: string };
  };
  home: string;
  /** each has its own list: a check polishes a copy, out of reach of the home's ignore files and its Tailwind */
  mode: 'check' | 'write';
  /** all else that decides the outcome: the look, the tools' versions, how the command itself works */
  rest: string[];
}

interface Kept {
  files: Record<string, string>;
  setup: string;
}

interface CleanFiles {
  has:  (name: string) => boolean;
  /** takes the text that was polished, never the file as it reads now: another thread may have saved it since */
  keep: (texts: Map<string, string>) => void;
}
