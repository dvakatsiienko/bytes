import type { BlueprintEntry } from '../../wire/index.ts';
import { blueprintName } from '../../wire/index.ts';

/** why no drawing can have this name, as far as this page knows; the server looks once more */
export const whyNoName = (
  name: string,
  blueprints: readonly BlueprintEntry[],
) => {
  if (name === '') return undefined;
  const taken = blueprints.find((one) => one.name === name);
  if (taken) return `${ name } is in ${ taken.repo } already`;
  const { error } = blueprintName.safeParse(name);

  return error?.issues[ 0 ]?.message;
};
