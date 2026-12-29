import { InputError } from '../server/store/index.ts';
import type { Marked } from '../wire/index.ts';
import { post } from './client.ts';

/** `<ask>… seen`, or `<ask>… applied <version>`; an ask is `ask-1`, or `ask-1@2` as `wait` prints it */
export const mark = async (designDir: string, args: string[]) => {
  const at = args.findIndex((arg) => arg === 'seen' || arg === 'applied');
  const as = args[ at ];
  const [ version, ...rest ] = args.slice(at + 1);
  if (at < 1 || rest.length > 0 || (as === 'seen' && version))
    throw new Error('mark <design> <ask>… seen | applied <version>');
  if (as === 'applied' && !version)
    throw new Error('applied needs the screen version, e.g. v1.20');
  const { marked, refused } = await post<Marked>(designDir, 'mark', {
    as,
    asks: args.slice(0, at),
    version,
  });
  if (marked.length > 0)
    console.log(
      `vellum: ${ marked.join(', ') } ${ as }${ version ? ` in ${ version }` : '' }`,
    );
  if (refused.length > 0)
    throw new InputError(
      refused
        .map(({ ask, why }) => `${ ask } not marked: ${ why }`)
        .join('\n        '),
    );
};
