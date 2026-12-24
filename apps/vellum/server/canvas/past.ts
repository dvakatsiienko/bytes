import { changedIn, fieldsIn, isSameIn, ownMark } from '../../layout/index.ts';
import { jsonOf } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import type { EditLog, Past } from './edit-log.ts';
import { standsIn, touchedIn } from './touched.ts';
import type { Known } from './touched.ts';

/**
 * What git or a hand did to a drawing between two looks, held against the log and never against the kept drawings alone: a part
 * our own edit took away may be back in an older state. Words that stand again as an edit once left them are that
 * edit's writer's; the rest is a hand's.
 */
export const pastIn = async (
  was: Canvas,
  now: Canvas,
  logOf: () => Promise<EditLog>,
  /** the part in the newest drawing that was put away and has it */
  newest: (id: string) => Promise<CanvasPart | undefined>,
): Promise<Past[ 'parts' ]> => {
  const others = [ ...now ].filter(([ id, part ]) => {
    const before = was.get(id);

    return !before || jsonOf(id, before) !== jsonOf(id, part);
  });
  if (others.length === 0) return [];
  const logged = await logOf();
  const known = touchedIn(logged);
  // in the file maybe, and its mark is still to come
  const open = [ ...logged.edits.values() ].flatMap(({ changes, is }) =>
    is === 'open' ? changes : [],
  );
  const parts = await Promise.all(
    others.map(async ([ id, part ]) => {
      const about = known.get(id);
      const mark = ownMark(id, part);
      // said already, by a line that a death cut off from the drawing it was about
      if (about?.stands === mark) return [];
      const before = was.get(id);
      const kept = before ? undefined : await newest(id);
      const isOurs = (field: string) =>
        open.some(
          ({ after, id: one }) =>
            one === id && after && isSameIn(field, after, part),
        );
      const changed = (
        before
          ? changedIn(before, part)
          : fieldsIn(part, (about && standsIn(about)) ?? kept).filter(
              (field) => !stoodSo(about, kept, field, part),
            )
      ).filter((field) => !isOurs(field));
      if (changed.length === 0) return [];
      const back = Object.fromEntries(
        changed.flatMap((field) => {
          const edit = about?.fields
            .get(field)
            ?.findLast(({ state }) => state && isSameIn(field, state, part));

          return edit?.edit === undefined ? [] : [[ field, edit.edit ]];
        }),
      );

      return [
        {
          fields: changed,
          id,
          mark,
          ...(Object.keys(back).length === 0 ? {} : { back }),
          ...(before || about || kept ? {} : { isNew: true as const }),
        },
      ];
    }),
  );

  return parts.flat();
};

/** in a part that is back, this field is as it was last known, so nobody did anything to it */
const stoodSo = (
  about: Known | undefined,
  kept: CanvasPart | undefined,
  field: string,
  part: CanvasPart,
) => {
  const last = about?.fields.get(field)?.at(-1);
  // what a hand wrote stands in no line, and in the drawings alone
  const state = last
    ? (last.state ?? kept)
    : ((about && standsIn(about)) ?? kept);

  return state !== undefined && isSameIn(field, state, part);
};
