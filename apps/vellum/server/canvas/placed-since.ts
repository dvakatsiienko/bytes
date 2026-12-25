import { changedIn } from '../../layout/index.ts';
import { isPlaced } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import { takenBackIn } from './edit-log.ts';
import type { Edit, EditLog } from './edit-log.ts';
import { PLACED } from './touched.ts';

type Said = Pick<EditLog, 'edits' | 'past'>;

/** the parts that came after this line of the log, or stand otherwise than they did then, each as it stood then: one that was put back is as it was */
export const placedSince = (
  { edits, past }: Said,
  seq: number,
): ReadonlyMap<string, CanvasPart | undefined> => {
  /** how each part stood then, and stands now */
  const parts = new Map<string, Record<'is' | 'was', CanvasPart | undefined>>();

  for (const { changes, seq: at } of doneIn(edits))
    for (const { after, before, id } of changes)
      parts.set(id, {
        is:  after,
        was: at <= seq ? after : (parts.get(id) ?? { was: before }).was,
      });

  return new Map([
    // what a hand or git did to a part is not told, only that it did
    ...past.flatMap(({ parts: byHand, seq: at }) =>
      at > seq ? byHand.map(({ id }) => [ id, parts.get(id)?.was ] as const) : [],
    ),
    ...[ ...parts ].flatMap(([ id, { is, was }]) =>
      is && (!was || !isPlacedAs(was, is)) ? [ [ id, was ] as const ] : [],
    ),
  ]);
};

/**
 * The pinned parts whose place somebody else gave by hand after this line of the log, and those git or a hand moved. An edit counts
 * while it stands: he placed the part, on the very spot where it stood too, or he took an edit back or did it again and that brought
 * its place or its pin back. What brought it back to how it stood then is no word on it.
 */
export const placedByHand = (
  canvas: Canvas,
  { edits, past }: Said,
  seq: number,
  who: string | undefined,
): ReadonlySet<string> => {
  const done = doneIn(edits);
  const isBack = takenBackIn(done);
  /** by the first line after this one that knows how it stood */
  const isAsThen = (id: string, then: number) => {
    const before = [
      ...done.map(({ changes, seq: at }) => ({ at, parts: changes })),
      ...past.map(({ parts, seq: at }) => ({
        at,
        parts: parts.map((part) => ({ before: part.was, ...part })),
      })),
    ]
      .toSorted((one, other) => one.at - other.at)
      .flatMap(({ at, parts }) =>
        parts.flatMap((part) => (part.id === id ? [{ at, part }] : [])),
      );
    const next = before.find(({ at }) => at > then)?.part;
    const last = before.findLast(
      ({ at, part }) => at <= then && 'after' in part,
    )?.part;
    // a line of git from before it said how a part stood: the last edit knows
    const was =
      next?.before ??
      (next && 'fields' in next && !next.isNew && last && 'after' in last
        ? last.after
        : undefined);
    const now = canvas.get(id);

    return !next || (!!was && !!now && isPlacedAs(was, now));
  };
  const byGit = past
    .filter(({ seq: at }) => at > seq)
    .flatMap(({ parts, seq: at }) =>
      parts.flatMap(({ fields, id, isNew }) => {
        if (!isNew && !fields.some((field) => PLACED.has(field))) return [];
        const last = done.findLast(
          (edit) =>
            edit.seq < at && edit.changes.some((change) => change.id === id),
        );

        return isAsThen(id, Math.max(seq, last?.seq ?? -1)) ? [] : [ id ];
      }),
    );
  /** what an undo or a redo is about in the end, and how many steps of taking back lie between */
  const rootOf = (edit: Edit, steps = 0): { root: Edit; steps: number } => {
    const taken = edits.get(edit.undoes ?? '');

    return taken ? rootOf(taken, steps + 1) : { root: edit, steps };
  };
  const byOthers = done.flatMap((edit) => {
    if (edit.seq <= seq || edit.asked.by === who) return [];
    const { root, steps } = rootOf(edit);
    if (isBack(root) !== (steps % 2 === 1)) return [];
    const placed = isByHand(root) && root.part !== undefined ? [ root.part ] : [];
    if (steps === 0) return placed;
    const pinned = edit.changes.flatMap(({ after, before, id }) =>
      isPinned(after) && !isPinned(before) ? [ id ] : [],
    );

    return [ ...placed, ...pinned ].filter((id) => !isAsThen(id, seq));
  });

  return new Set([
    ...byGit,
    ...byOthers.filter((id) => isPinned(canvas.get(id))),
  ]);
};

const doneIn = (edits: EditLog[ 'edits' ]) =>
  [ ...edits.values() ]
    .filter(({ is }) => is === 'done')
    .toSorted((one, other) => one.seq - other.seq);
const isPlacedAs = (one: CanvasPart, other: CanvasPart) =>
  !changedIn(one, other).some((field) => PLACED.has(field));
const isByHand = ({ asked }: Edit) =>
  asked.does === 'resize' ||
  (asked.does === 'move' && asked.at !== undefined) ||
  (asked.does === 'add' && 'at' in asked.part);
const isPinned = (part: CanvasPart | undefined) =>
  isPlaced(part) && part.pin === true;
