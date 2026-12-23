import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/** one command to a browser with no window; a call that is stopped halfway closes nothing, so the browser goes by itself after a minute */
export const browse = async (
  session: string,
  args: readonly string[],
  timeout = 20_000,
) => {
  // a tool of the mac, no package of this repo
  const browser = 'agent-browser';
  // a setting of the shell could mean a browser that is open on his screen
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([ name ]) => !name.startsWith('AGENT_BROWSER_'),
    ),
  );
  await promisify(execFile)(
    browser,
    [
      '--session',
      session,
      '--idle-timeout',
      '1m',
      '--headed',
      'false',
      ...args,
    ],
    { env, timeout },
  ).catch((error: NodeJS.ErrnoException & { stderr?: string }) => {
    throw new Error(
      error.code === 'ENOENT'
        ? 'a picture needs agent-browser: brew install agent-browser'
        : `no picture: ${ error.stderr?.trim() || error.message }`,
      { cause: error },
    );
  });
};
