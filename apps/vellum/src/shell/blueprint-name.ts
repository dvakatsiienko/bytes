import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { blueprintName, sayDeleted } from '../../wire/index.ts';

/** the deleted one that alone stands in the way of a name; with one that is there too, neither way out of it would free the name */
export const deletedInTheWay = (
  name: string | undefined,
  blueprints: readonly BlueprintEntry[],
  deleted: readonly DeletedBlueprint[],
) =>
  blueprints.some((one) => one.name === name)
    ? undefined
    : deleted.find((one) => one.name === name);

/** why no drawing can have this name, as far as this page knows; the server looks once more */
export const whyNoName = (
  name: string,
  blueprints: readonly BlueprintEntry[],
  deleted: readonly DeletedBlueprint[],
) => {
  if (name === '') return undefined;
  const taken = blueprints.find((one) => one.name === name);
  if (taken) return `${ name } is in ${ taken.repo } already`;
  if (deleted.some((one) => one.name === name)) return sayDeleted(name);
  const { error } = blueprintName.safeParse(name);

  return error?.issues[ 0 ]?.message;
};
