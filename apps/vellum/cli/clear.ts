import { InputError } from '../server/store/index.ts';
import type { Cleared } from '../wire/index.ts';
import { post } from './client.ts';

/** the finished rounds go to the Trash; one that must stay is named, and that is a failure */
export const clear = async (designDir: string) => {
  const { cleared, kept } = await post<Cleared>(designDir, 'clear');
  console.log(
    cleared.length > 0
      ? `vellum: in the Trash now: ${ cleared.map((round) => `round ${ round }`).join(', ') }`
      : 'vellum: nothing to clear',
  );
  if (kept.length > 0)
    throw new InputError(
      kept.map(({ round, why }) => `round ${ round } stays: ${ why }`).join('; '),
    );
};
