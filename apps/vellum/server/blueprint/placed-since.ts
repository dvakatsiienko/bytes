import { changedIn } from '../../layout/index.ts';
import { isPlaced } from '../../wire/index.ts';
import type { Blueprint, BlueprintPart } from '../../wire/index.ts';
import { takenBackIn } from './edit-log.ts';
import type { Edit, EditLog, Past } from './edit-log.ts';
import { PLACED } from './touched.ts';

type Said = Pick<EditLog, 'edits' | 'past'>;

/** the parts that came after this line of the log, or stand otherwise than they did then, each as it stood then if anybody knows: one that was put back is as it was */
export const placedSince = (
  blueprint: Blueprint,
  said: Said,
  seq: number,
): ReadonlyMap<string, BlueprintPart | undefined> => {
  const lines = linesIn(said);

  return new Map(
    [ ...lines ].flatMap(([ id, its ]) => {
      const now = blueprint.get(id);
      if (!now || !its.some(({ at }) => at > seq)) return [];
      const was = stoodAt(its, seq);

      return was && isPlacedAs(was, now) ? [] : [ [ id, was ] as const ];
    }),
  );
};

/**
 * The pinned parts whose place somebody else gave by hand after this line of the log, and those git or a hand moved. An edit counts
 * while it stands: he placed the part, on the very spot where it stood too, or he took an edit back or did it again and that brought
 * its place or its pin back. What brought it back to how it stood then is no word on it.
 */
export const placedByHand = (
  blueprint: Blueprint,
  said: Said,
  seq: number,
  who: string | undefined,
): ReadonlySet<string> => {
  const { edits } = said;
  const done = doneIn(edits);
  const isBack = takenBackIn(done);
  const lines = linesIn(said);
  const isAsThen = (id: string, then = seq) => {
    const was = stoodAt(lines.get(id) ?? [], then);
    const now = blueprint.get(id);

    return !!was && !!now && isPlacedAs(was, now);
  };
  /** the last time git gave it another place */
  const byGitAt = (its: readonly Line[]) =>
    its.findLast((one) => 'fields' in one && isPlacing(one))?.at ?? -1;
  const byGit = [ ...lines ].flatMap(([ id, its ]) => {
    const at = byGitAt(its);
    if (at <= seq) return [];
    const last = its.findLast((one) => one.at < at && 'after' in one)?.at ?? -1;

    return isAsThen(id) || (last > seq && isAsThen(id, last)) ? [] : [ id ];
  });
  /** what an undo or a redo is about in the end, and how many steps of taking back lie between */
  const rootOf = (edit: Edit, steps = 0): { root: Edit; steps: number } => {
    const taken = edits.get(edit.undoes ?? '');

    return taken ? rootOf(taken, steps + 1) : { root: edit, steps };
  };
  const byOthers = done.flatMap((edit) => {
    if (edit.seq <= seq || edit.asked.by === who) return [];
    const { root, steps } = rootOf(edit);
    if (isBack(root) !== (steps % 2 === 1)) return [];
    const placed = placedIn(root);
    if (steps === 0)
      return placed.filter(
        (id) => byGitAt(lines.get(id) ?? []) < edit.seq || !isAsThen(id),
      );
    const pinned = edit.changes.flatMap(({ after, before, id }) =>
      isPinned(after) && !isPinned(before) ? [ id ] : [],
    );

    return [ ...placed, ...pinned ].filter((id) => !isAsThen(id));
  });

  return new Set([
    ...byGit,
    ...byOthers.filter((id) => isPinned(blueprint.get(id))),
  ]);
};

/** all that was said of each part, by an edit or by git, in the order of the log */
const linesIn = ({ edits, past }: Said): ReadonlyMap<string, Line[]> =>
  Map.groupBy(
    [
      ...doneIn(edits).flatMap(({ changes, seq: at }) =>
        changes.map(({ after, before, id }): Line => ({
          after,
          at,
          before,
          id,
        })),
      ),
      ...past.flatMap(({ parts, seq: at }) =>
        parts.map((part): Line => ({ ...part, at })),
      ),
    ].toSorted((one, other) => one.at - other.at),
    ({ id }) => id,
  );
/** how the part stood after this line of the log, by the first one that touched it since; none when it was not there, or nobody knows */
const stoodAt = (
  its: readonly Line[],
  seq: number,
): BlueprintPart | undefined => {
  const next = its.find(({ at }) => at > seq);
  if (!next) return undefined;
  if (!('fields' in next)) return next.before;
  if (next.was || next.isNew) return next.was;
  // a line of git from before it said how a part stood: an edit knows, if it was the last to touch it
  const last = its.findLast(({ at }) => at <= seq);

  return last && 'after' in last ? last.after : undefined;
};
const isPlacing = ({ fields, isNew }: Past[ 'parts' ][ number ]) =>
  isNew === true || fields.some((field) => PLACED.has(field));
type Line = { at: number; id: string } & (
  | { after: BlueprintPart | undefined; before: BlueprintPart | undefined }
  | Past[ 'parts' ][ number ]
);

const doneIn = (edits: EditLog[ 'edits' ]) =>
  [ ...edits.values() ]
    .filter(({ is }) => is === 'done')
    .toSorted((one, other) => one.seq - other.seq);
const isPlacedAs = (one: BlueprintPart, other: BlueprintPart) =>
  !changedIn(one, other).some((field) => PLACED.has(field));
/** the parts this edit gave their place by hand */
const placedIn = ({ asked, changes, part }: Edit): readonly string[] => {
  if (asked.does === 'several')
    return asked.edits.flatMap((one) =>
      one.does === 'move' && one.at !== undefined ? [ one.part ] : [],
    );
  // the roots come first
  if (asked.does === 'copy')
    return changes.slice(0, asked.roots.length).map(({ id }) => id);
  const isByHand =
    asked.does === 'resize' ||
    (asked.does === 'move' && asked.at !== undefined) ||
    (asked.does === 'add' && 'at' in asked.part);

  return isByHand && part !== undefined ? [ part ] : [];
};
const isPinned = (part: BlueprintPart | undefined) =>
  isPlaced(part) && part.pin === true;
