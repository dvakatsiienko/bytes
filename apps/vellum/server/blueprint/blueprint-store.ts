import { readFileSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  applyEdit,
  applyUndo,
  changedIn,
  drawingOf,
  fieldsIn,
  isIn,
  isSameIn,
  looseArrows,
  screensNamedIn,
} from '../../layout/index.ts';
import type { Applied, Change, Highest, Shapes } from '../../layout/index.ts';
import { DIMA, isPlaced, jsonOf, kindOf, numberOf } from '../../wire/index.ts';
import type {
  Blueprint,
  BlueprintEdit,
  BlueprintPart,
  HoldBody,
  Landed,
} from '../../wire/index.ts';
import { GoneError, InputError } from '../errors.ts';
import { createTurns } from '../turns.ts';
import { besideOf, swapIf } from '../write-whole.ts';
import { readBlueprint, textOf } from './blueprint-file.ts';
import type { BlueprintRead } from './blueprint-file.ts';
import { drawnBetween } from './drawn-by-him.ts';
import type { Between } from './drawn-by-him.ts';
import {
  givenBut,
  logDone,
  logDrawnAnew,
  logDropped,
  logEdit,
  logNotNow,
  logPast,
  logRefused,
  readEdits,
  undoableFor,
} from './edit-log.ts';
import type { EditLog, NewEdit } from './edit-log.ts';
import { createHolds } from './holds.ts';
import { placedByHand, placedSince } from './placed-since.ts';
import { cornersIn, placedBy, standsIn, touchedIn } from './touched.ts';
import type { Corners, Pair } from './touched.ts';
import { toldOf, whyUnseen } from './unseen.ts';
import { createVersions } from './versions.ts';

/**
 * One blueprint on disk. The file is git's: whoever changes it is right, and an
 * edit goes on top of what it holds. The log is ours: an edit is in it before it
 * is in the file, so a death anywhere loses none and puts none there twice.
 * Everything runs one after another; one server may hold a blueprint, never two.
 */
export const createBlueprintStore = ({
  dir,
  file,
  isLink = () => false,
  mustStand = () => {},
  onStep = () => {},
  onWork = () => {},
  shapeOf = () => Promise.resolve(undefined),
}: Place) => {
  const log = join(dir, 'edits.jsonl');
  const versions = createVersions(dir);
  const turns = createTurns();
  const inTurn = <T>(work: () => Promise<T>) =>
    turns(() => {
      mustStand();

      return work();
    });
  const holds = createHolds(join(dir, 'holds.json'), Date.now, mustStand);

  // git may put a link there between any two looks
  const readOnce = async (): Promise<Looked> => {
    if (isLink()) return { is: 'link' };
    const read = await readFileOnce(file);

    // one that came while it was read: what was read may lie outside
    return isLink() ? { is: 'link' } : read;
  };

  /** what the file holds; a good one somebody else wrote is seen, and what it took the place of is kept */
  const look = async (): Promise<Looked> => {
    let read = await readOnce();

    // it may be half written this moment, or away between git's delete and its write
    for (
      let waited = 0;
      waited < LATE_MS && isUnfinished(read);
      waited += STEP_MS
    ) {
      await later(STEP_MS);
      read = await readOnce();
    }
    if (read.is === 'good') {
      await notePast(read.text, read.blueprint);
      await versions.see(read.text, 'other');
    }

    return read;
  };

  /** what differs from the last text and from every edit of ours: git or a hand did it. Said in the log before that text is the last one, so a death between the two says it twice */
  const notePast = async (text: string, now: Blueprint) => {
    const last = await versions.last();
    if (last === undefined || last === text) return;
    const was = readBlueprint(last);
    if (was.is !== 'good') return;
    const { newest } = versions.replaced();
    const others: [string, BlueprintPart, BlueprintPart | undefined][] = [];

    for (const [ id, part ] of now) {
      // one that a branch took away and brought back is no new one
      const before = was.blueprint.get(id) ?? (await newest(id));
      if (!before || jsonOf(id, before) !== jsonOf(id, part))
        others.push([ id, part, before ]);
    }
    const logged = await readEdits(log);
    const known = touchedIn(logged);
    const open = [ ...logged.edits.values() ].flatMap(({ changes, is }) =>
      is === 'open' ? changes : [],
    );
    const parts = others.flatMap(([ id, part, before ]) => {
      const about = known.get(id);
      const byGitAt = logged.past.findLast(({ parts: its }) =>
        its.some((one) => one.id === id),
      )?.seq;
      const ours = [
        // once git had it otherwise, it is git too that puts it back
        about && (about.last > (byGitAt ?? -1) ? standsIn(about) : undefined),
        ...open.map((change) => (change.id === id ? change.after : undefined)),
      ].filter((state) => state !== undefined);
      const fields = (before ? changedIn(before, part) : fieldsIn(part)).filter(
        (field) => !ours.some((state) => isSameIn(field, state, part)),
      );

      return fields.length === 0
        ? []
        : [
            {
              fields,
              id,
              ...(before ? { was: before } : { isNew: true as const }),
            },
          ];
    });
    await logPast(log, parts);
  };

  const shapesFor = async (blueprint: Blueprint, asked: BlueprintEdit) => {
    const named = [
      ...blueprint.values(),
      ...(asked.does === 'add' ? [ asked.part ] : []),
      ...(asked.does === 'change' ? [ asked.set ] : []),
    ]
      .flatMap((part) =>
        'screen' in part && typeof part.screen === 'string'
          ? [ part.screen ]
          : [],
      )
      .concat(asked.does === 'dig' ? screensNamedIn(asked.draw, true) : []);

    return asked.does === 'add' ||
      asked.does === 'dig' ||
      asked.does === 'resize' ||
      asked.does === 'tidy' ||
      (asked.does === 'change' && 'screen' in asked.set)
      ? shapesOf(named, shapeOf)
      : new Map();
  };

  /** nobody but he changes what is in his hand; and nothing is said of how it stands there */
  const heldFrom = (
    blueprint: Blueprint,
    asked: BlueprintEdit,
    changes: Parameters<typeof holds.touchedBy>[ 1 ],
  ) => {
    const held =
      asked.by === DIMA ? undefined : holds.touchedBy(blueprint, changes);

    return held === undefined ? undefined : { held };
  };

  /** the blueprint with the edit in it, or why it can't be */
  const make = async (
    blueprint: Blueprint,
    asked: BlueprintEdit,
    logged: EditLog,
  ): Promise<Made> => {
    const { drawnAbove, edits } = logged;
    const drawing = drawingOf(blueprint, drawnAbove);
    /** no edit may leave a file that this same code can't read: then nothing goes in any more, and nothing takes it back */
    const madeBy = (
      {
        blueprint: made,
        changes,
        dug,
        part,
      }: Exclude<Applied, { refused: string }>,
      undoes?: string,
    ): Made => {
      const refused = whyUnread(made);
      if (refused !== undefined) return { refused };

      return {
        blueprint: made,
        edit:      {
          ...aroundOf(blueprint, changes),
          asked,
          changes,
          drawing,
          ...(dug ? { dug } : {}),
          // nothing in what it leaves may tell any more which drawing this is
          ...(drawingOf(made, drawnAbove) === drawing
            ? {}
            : { left: [ ...made.keys() ] }),
          part,
          ...(undoes === undefined ? {} : { undoes }),
        },
      };
    };
    if (asked.does !== 'undo' && asked.does !== 'redo') {
      const made = applyEdit(
        blueprint,
        asked,
        givenBut(edits, await versions.highest(), asked.id),
        await shapesFor(blueprint, asked),
      );
      if ('refused' in made) return made;
      const held = heldFrom(blueprint, asked, made.changes);
      if (held) return held;
      const refused = await whyUnseen(blueprint, asked, made.changes, {
        log:            logged,
        partsOtherThan: versions.replaced().partsOtherThan,
      });

      return refused === undefined ? madeBy(made) : { refused };
    }
    const taken = undoableFor(edits, asked, { blueprint, drawing });
    if ('refused' in taken) return taken;
    const { asked: undone, changes, part, seq, undoes } = taken.found;
    const back = applyUndo(
      blueprint,
      part,
      changes,
      placedSince(blueprint, logged, seq),
      undoes !== undefined,
      // his own ⌘Z takes a section back with all that is in it
      asked.by === DIMA
        ? undefined
        : placedByHand(blueprint, logged, seq, asked.by),
    );
    // the same words said again by somebody else are that one's
    const other =
      'refused' in back
        ? undefined
        : saidSince(
            logged,
            undone.id,
            new Set(back.changes.map(({ id }) => id)),
          );
    const made =
      'refused' in back
        ? back
        : other === undefined
          ? madeBy(back, undone.id)
          : { refused: `${ other } was changed since` };
    if (!('refused' in made))
      return (
        ('edit' in made && heldFrom(blueprint, asked, made.edit.changes)) ||
        made
      );
    const isNamed = 'edit' in asked && asked.edit !== undefined;
    // with that part out of its way the same step is done; asked again with it still there, he wants the one before
    const isKept = 'isInWay' in made && made.isInWay && !taken.wasRefused;

    return {
      // named by its writer it is no step back, and the next one means what it meant before
      ...(isNamed
        ? {}
        : {
            meant: {
              asked,
              changes: [],
              drawing,
              ...(isKept ? { isInWay: true } : {}),
              part,
              undoes:  undone.id,
            },
          }),
      refused: `the ${ undone.does === 'several' ? 'change of several parts' : undone.does } of edit ${ undone.id } can't be taken back: ${ made.refused }${ isNamed || isKept ? '' : `. the next ${ asked.does } goes past it` }`,
    };
  };

  /** puts an edit that is in the log into the file, unless it is there; done over when the file changed under it */
  const land = async (
    edit: NewEdit,
    isNew: boolean,
    mustBeMeant: () => void = () => {},
  ): Promise<Landed> => {
    const { id } = edit.asked;
    let now = edit;

    for (let tries = 0; tries < TRIES; tries += 1) {
      const read = await look();
      if (read.is !== 'good') {
        const why = whyNot(read);
        // one from before a death may be in it: that is told once the file can be read
        if (!isNew) return { is: 'unknown', why };
        await (isUnfinished(read) ? logNotNow : logDropped)(log, id, why);

        return { is: isUnfinished(read) ? 'not now' : 'refused', why };
      }
      if (isIn(read.blueprint, now.changes)) {
        mustBeMeant();
        onWork();
        await logDone(log, id);

        return saved(now);
      }
      const made = await make(read.blueprint, edit.asked, await readEdits(log));
      if ('held' in made) {
        const why = `dima has ${ made.held }`;
        await logNotNow(log, id, why);

        return { held: made.held, is: 'not now', why };
      }
      if ('refused' in made) {
        if (made.meant) await logRefused(log, made.meant, made.refused);
        else await logDropped(log, id, made.refused);

        return { is: 'refused', why: made.refused };
      }
      if (!isDeepStrictEqual(made.edit.changes, now.changes))
        await logEdit(log, made.edit);
      now = made.edit;
      const text = textOf(made.blueprint);
      // git may have brought another one while this waited; the swap is for the text of this very look
      mustBeMeant();
      const isSwapped = await swapIf(
        file,
        text,
        () => !isLink() && textNow(file) === read.text,
        () => onStep('before the swap'),
        besideOf(file),
        onWork,
      );
      if (!isSwapped) continue;
      await onStep('after the swap');
      await logDone(log, id);
      await onStep('after the mark');
      await versions.see(text, 'us');

      return {
        ...saved(now),
        ...toldOf(read.blueprint, made.blueprint, edit.asked, made.edit),
      };
    }
    const why = 'the file changes faster than an edit gets in';
    await logNotNow(log, id, why);

    return { is: 'not now', why };
  };

  /** what is drawn of the file: the last good drawing while it holds none that can be read */
  const lastIn = ({ edits }: EditLog, now: Blueprint) => {
    // for all that are asked for at once: a log is long
    const lasts = new Map(
      [ ...edits.values() ]
        .filter((edit) => edit.is === 'done')
        .flatMap(({ around, at, changes, seq }) => {
          const stood = around && new Map(Object.entries(around));

          return changes.map(
            (change) => [ change.id, { ...change, at, seq, stood }] as const,
          );
        }),
    );
    const known = new Map<Blueprint, Corners>();
    /** the corners of a drawing as it stood after that line of the log */
    const cornersAt = (blueprint: Blueprint, seq: number) => {
      const corners =
        known.get(blueprint) ??
        cornersIn(blueprint, {
          edits: new Map([ ...edits ].filter(([ , edit ]) => edit.seq <= seq)),
        });
      known.set(blueprint, corners);

      return corners;
    };

    const once = versions.partsOnce();

    return (id: string) =>
      lastOf(id, edits, lasts.get(id), { cornersAt, now, once });
  };
  const lastOf = async (
    id: string,
    edits: EditLog[ 'edits' ],
    last:
      | (Change & { at: string; seq: number; stood: Blueprint | undefined })
      | undefined,
    {
      cornersAt,
      now,
      once,
    }: {
      cornersAt: (blueprint: Blueprint, seq: number) => Corners;
      now:       Blueprint;
      once:      ReturnType<typeof versions.partsOnce>;
    },
  ): Promise<Once | undefined> => {
    // git or a hand had it after that edit, and that drawing is a kept one; else the edit knows it
    const kept = await once(id, last ? Date.parse(last.at) : 0);
    const part = kept?.part ?? last?.after ?? last?.before;
    if (part) {
      const section = isPlaced(part) ? part.in : undefined;
      if (section === undefined) return { by: [ 0, 0 ], part };
      // up to when it stood there: the corner may have gone on without it
      const seqs = [ ...edits.values() ]
        .filter(({ at }) => kept && Date.parse(at) <= kept.until)
        .map(({ seq }) => seq);
      const until = kept ? Math.max(-1, ...seqs) : (last?.seq ?? -1);
      const [ is, was ] = [
        cornersAt(now, Infinity),
        cornersAt(kept?.whole ?? last?.stood ?? now, until),
      ].map((corners) => corners.get(section) ?? ([ 0, 0 ] as const)) as [
        Pair,
        Pair,
      ];

      return { by: [ is[ 0 ] - was[ 0 ], is[ 1 ] - was[ 1 ] ], part };
    }
    const given = givenBut(edits, await versions.highest());

    return numberOf(id) <= (given[ kindOf(id) ] ?? 0)
      ? { part: { at: [ 0, 0 ], size: [ 0, 0 ], text: '' } }
      : undefined;
  };
  const drawnOf = async (read: Awaited<ReturnType<typeof look>>) => {
    if (read.is === 'newer' && read.blueprint) return read.blueprint;
    const last = readBlueprint((await versions.last()) ?? '');

    return last.is === 'good' ? last.blueprint : undefined;
  };

  /** the edits a death left between the log and the mark land first, oldest first; the log as it is after that */
  const settled = async () => {
    const known = await readEdits(log);
    const open = [ ...known.edits.values() ].filter(({ is }) => is === 'open');

    for (const edit of open) await land(edit, false);

    return open.length > 0 ? readEdits(log) : known;
  };

  return {
    /** a new one, whole or not at all, where no file is; false when there is one after all. `draw` gets the numbers a blueprint of this name gave before */
    create: (
      draw: (highest: Highest) => Blueprint = () => new Map(),
      /** asked right before the file is there: git may have brought one of its name elsewhere */
      isFree: () => boolean = () => true,
      /** it is another drawing than the one that was here */
      onAnew: () => void = () => {},
    ) =>
      inTurn(async () => {
        const { edits } = await readEdits(log);
        const above = givenBut(edits, await versions.highest());
        const drawn = draw(above);
        const why = whyUnread(drawn);
        if (why) throw new InputError(why);
        const text = textOf(drawn);
        await mkdir(dirname(file), { recursive: true });
        const isMade = await swapIf(
          file,
          text,
          () => !isLink() && textNow(file) === undefined && isFree(),
          // before the file: a death between the two costs only the undos of a drawing that is gone
          async () => {
            const hadOne =
              edits.size > 0 || (await versions.last()) !== undefined;
            if (textNow(file) !== undefined || !isFree()) return;
            if (hadOne) await logDrawnAnew(log, above);
          },
          besideOf(file),
          onAnew,
        );
        if (isMade) await versions.see(text, 'other');

        return isMade;
      }),
    edit: (
      asked: BlueprintEdit,
      /** throws when it was meant for an earlier drawing; the name may go to another while it waits here */
      mustBeMeant: () => void = () => {},
    ): Promise<Landed> =>
      inTurn(async () => {
        mustBeMeant();
        const logged = await settled();
        const known = logged.edits.get(asked.id);
        if (known) {
          if (!isDeepStrictEqual(known.asked, asked))
            return {
              is:  'refused',
              why: `${ asked.id } is the id of another edit`,
            };
          if (known.isOfOld)
            return {
              is:  'refused',
              why: `${ asked.id } was an edit of the drawing before this one`,
            };
          if (known.is === 'done') return saved(known);
          if (known.is === 'open')
            return { is: 'unknown', why: whyNot(await look()) };
          if (!known.canAgain) return { is: 'refused', why: known.why };
        }
        const read = await look();
        if (read.is !== 'good')
          return {
            is:  isUnfinished(read) ? 'not now' : 'refused',
            why: whyNot(read),
          };
        const made = await make(read.blueprint, asked, logged);
        if ('held' in made)
          return {
            held: made.held,
            is:   'not now',
            why:  `dima has ${ made.held }`,
          };
        if ('refused' in made) {
          if (made.meant) await logRefused(log, made.meant, made.refused);

          return {
            is:  'refused',
            ...(made.isEmpty && { isEmpty: true }),
            why: made.refused,
          };
        }
        await onStep('before the log');
        await logEdit(log, made.edit);
        await onStep('after the log');

        try {
          return await land(made.edit, true, mustBeMeant);
        } catch (error) {
          if (error instanceof GoneError)
            await logDropped(log, asked.id, error.message);
          throw error;
        }
      }),
    /** runs `move`, which takes the file away, while the file is a good one nobody has in hand; the last look and `move` have nothing between them. Why not, when it can't be */
    goes: (move: () => string | undefined): Promise<string | undefined> =>
      inTurn(async () => {
        await settled();
        const read = await look();
        if (read.is !== 'good') return whyNot(read);
        const held = holds.any();
        if (held !== undefined)
          return `${ held } is being moved on a page right now`;
        if (isLink() || textNow(file) !== read.text)
          return 'its file changed this moment: try again';

        return move();
      }),
    /** the same for one with no file: `move` takes the store alone, and looks itself whether git brought one */
    goesWithNoFile: (
      move: () => string | undefined,
    ): Promise<string | undefined> => inTurn(() => Promise.resolve(move())),
    /** not after what is written now: from this moment on no agent's edit goes under his hand */
    hold: (sign: HoldBody) => {
      mustStand();

      return holds.sign(sign);
    },
    holdOn:    holds.goOn,
    letGo:     holds.end,
    /** the parts that are gone, by id, each as it was last known here; one that no drawing holds any more has no words */
    onceThere: (ids: readonly string[]): Promise<ReadonlyMap<string, Once>> =>
      inTurn(async () => {
        const logged = await readEdits(log);
        const now = (await drawnOf(await look())) ?? new Map();
        const once = new Map<string, Once>();
        const find = lastIn(logged, now);

        for (const id of ids) {
          const found = await find(id);
          if (found) once.set(id, found);
        }

        return once;
      }),
    /** what dima drew after one edit of his, up to another */
    drawnByHim: (between: Between) =>
      inTurn(async () => {
        const { drawnAbove, edits } = await readEdits(log);
        const read = await look();
        // while the file can't be read, as the page shows it: nothing is gone
        const blueprint = await drawnOf(read);

        return drawnBetween(
          edits,
          { blueprint, drawing: drawingOf(blueprint ?? new Map(), drawnAbove) },
          between,
        );
      }),
    /** puts a kept drawing into the file; what stood there is kept, so this can be taken back too */
    giveBack: (
      name: string,
      {
        onBack = () => {},
        isNew = false,
        ownNow = () => undefined,
      }: {
        onBack?: () => void;
        /** only where no file is: what git or a hand put there meanwhile stays */
        isNew?:  boolean;
        /** its text, where the name can stand for another one by now */
        ownNow?: () => string | undefined;
      } = {},
    ): Promise<GivenBack> =>
      inTurn(async () => {
        const read = await look();
        const own = ownNow();
        if (read.is === 'newer' || read.is === 'link')
          return { refused: whyNot(read) };
        // it could not be kept as it is
        if (read.is === 'broken' && read.why === NO_TEXT)
          return { refused: `${ whyNot(read) }: move it away first` };
        if (isNew && read.is !== 'gone')
          return { refused: 'a file of that name came this moment' };
        const now = 'text' in read ? read.text : undefined;
        const version =
          own === undefined
            ? (await versions.list(now)).find((one) => one.name === name)
            : { parts: partsIn(own), text: own };
        if (!version) return { refused: `there is no kept drawing ${ name }` };
        if (version.parts === undefined)
          return { refused: `${ name } was broken when it was put away` };
        const last = await versions.last();
        if (last !== undefined && last !== now && last !== version.text)
          await versions.keep(last);
        if (now?.trim()) await versions.keep(now);
        // git takes the folder away with its last drawing
        await mkdir(dirname(file), { recursive: true });
        const isSwapped = await swapIf(
          file,
          version.text,
          () => !isLink() && textNow(file) === now,
          () => onStep('before the swap'),
        );
        if (!isSwapped)
          return { refused: 'the file changed this moment: look again' };
        onBack();
        const given = readBlueprint(version.text);
        if (given.is === 'good') await notePast(version.text, given.blueprint);
        await versions.see(version.text, 'us');

        return { parts: version.parts };
      }),
    /** the file, and what is drawn of it: the last good drawing while it holds none that can be read */
    read: () =>
      inTurn(async () => {
        const read = await look();
        const drawn = await drawnOf(read);

        const logged = await readEdits(log);
        const { broken, drawnAbove, edits } = logged;
        const drawing = drawingOf(drawn ?? new Map(), drawnAbove);
        const canStep = (does: 'redo' | 'undo') =>
          drawn !== undefined &&
          'found' in
            undoableFor(
              edits,
              { by: DIMA, does, id: 'none' },
              { blueprint: drawn, drawing },
            );

        const given = givenBut(edits, await versions.highest());
        const added = [ ...edits.values() ].flatMap(({ asked, is, part }) =>
          is === 'done' && asked.by === DIMA && asked.does === 'add' && part
            ? [ [ asked.id, part ] as const ]
            : [],
        );
        const copied = [ ...edits.values() ].flatMap(({ asked, changes, is }) =>
          is === 'done' && asked.by === DIMA && asked.does === 'copy'
            ? [
                [
                  asked.id,
                  // the roots come first
                  changes.slice(0, asked.roots.length).map(({ id }) => id),
                ] as const,
              ]
            : [],
        );

        return {
          added:   Object.fromEntries(added.slice(-MOST_ADDED)),
          broken,
          copied:  Object.fromEntries(copied.slice(-MOST_ADDED)),
          corners: cornersIn(drawn ?? new Map(), logged),
          drawing,
          drawn,
          given,
          isLast:
            read.is !== 'good' && !(read.is === 'newer' && read.blueprint),
          loose:        drawn ? looseArrows(drawn) : [],
          newest:       drawnAbove.length,
          placedByDima: drawn ? placedBy(drawn, touchedIn(logged), DIMA) : [],
          steps:        { redo: canStep('redo'), undo: canStep('undo') },
          why:          read.is === 'good' ? undefined : whyNot(read),
        };
      }),
    /** once, when a server starts */
    start: () =>
      inTurn(async () => {
        if (!isLink()) await rm(besideOf(file), { force: true });
        await look();
        await settled();
      }),
    versions: () =>
      inTurn(async () => {
        const read = await look();

        return versions.list('text' in read ? read.text : undefined);
      }),
  };
};

/** so many of his new parts can be on their way to his page */
const MOST_ADDED = 50;

/** the sections it took parts out of, as they stood: git can bring any of them back in another size, and a spot beside such a part is told from there */
const aroundOf = (blueprint: Blueprint, changes: NewEdit[ 'changes' ]) => {
  const around = changes.flatMap(({ after, before }) => {
    const id = !after && isPlaced(before) ? before.in : undefined;
    const section = id === undefined ? undefined : blueprint.get(id);

    return id !== undefined && section ? [ [ id, section ] as const ] : [];
  });

  return around.length > 0 ? { around: Object.fromEntries(around) } : {};
};

const saved = ({ asked, changes, dug, part }: NewEdit): Landed => ({
  also: changes.flatMap(({ id }) => (id === part ? [] : [ id ])),
  ...(dug ? { dug } : {}),
  edit: asked.id,
  is:   'saved',
  part,
});

const partsIn = (text: string) => {
  const read = readBlueprint(text);

  return read.is === 'good' ? read.blueprint.size : undefined;
};

/** the page of each screen that is there */
export const shapesOf = async (
  named: readonly string[],
  shapeOf: ShapeOf,
): Promise<Shapes> =>
  new Map(
    (
      await Promise.all(
        [ ...new Set(named) ].map(async (says) => {
          const shape = await shapeOf(says);

          return shape ? [ [ says, shape ] as const ] : [];
        }),
      )
    ).flat(),
  );

/** no edit may leave a file that this same code can't read: then nothing goes in any more, and nothing takes it back */
const whyUnread = (blueprint: Blueprint) => {
  const read = readBlueprint(textOf(blueprint));

  return read.is === 'good'
    ? undefined
    : `the file it makes could not be read again: ${ 'why' in read ? read.why : read.is }`;
};

/** the first of these parts of an edit with a field that stands as it left it, and by another edit since; a branch that comes and goes brings back what was there */
const saidSince = (logged: EditLog, id: string, taken: ReadonlySet<string>) => {
  const edit = logged.edits.get(id);
  if (!edit) return undefined;
  const at = edit.seq;
  const known = touchedIn(logged);

  const own = edit.changes.filter(({ isResize }) => isResize);

  return (own.length > 0 ? own : edit.changes).find(
    ({ after, before, id: part }) =>
      after &&
      taken.has(part) &&
      (before ? changedIn(before, after) : fieldsIn(after)).some((field) => {
        const last = known
          .get(part)
          ?.fields.get(field)
          ?.findLast(({ isHand }) => !isHand);

        return last !== undefined && last.at > at && !last.same.includes(at);
      }),
  )?.id;
};

const readFileOnce = async (file: string): Promise<Looked> => {
  const bytes = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!bytes) return { is: 'gone' };
  const text = bytes.toString('utf8');

  // written back it would not be the same file
  return Buffer.from(text).equals(bytes)
    ? { ...readBlueprint(text), text }
    : { is: 'broken', text, why: NO_TEXT };
};
const NO_TEXT = 'it is not utf-8 text';

const textNow = (file: string) => {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
};

const isUnfinished = ({ is }: Looked) =>
  is === 'gone' || is === 'empty' || is === 'broken';

/** why no edit goes in, in words */
const whyNot = (read: Looked) => {
  switch (read.is) {
    case 'good':
      return 'the file changed this moment: send it again';
    case 'gone':
      return 'its file is gone';
    case 'link':
      return 'its file is a link, or lies behind one';
    case 'empty':
      return 'its file is empty';
    case 'broken':
      return `its file is broken: ${ read.why }`;
    case 'newer':
      return `its file is of version ${ read.version }, newer than this vellum`;
    default:
      return read satisfies never;
  }
};

const later = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const TRIES = 5;
const LATE_MS = 300;
const STEP_MS = 50;

/** where a check may stop a server or change the file under it */
export type Step =
  | 'after the log'
  | 'after the mark'
  | 'after the swap'
  | 'before the log'
  | 'before the swap';

type Made =
  | { blueprint: Blueprint; edit: NewEdit }
  /** the part he has in his hand */
  | { held: string }
  /** `meant`: an undo that found its edit and can't take it back */
  | { isEmpty?: true; meant?: NewEdit; refused: string };

interface Place {
  /** this blueprint's own folder in the store: its log and its kept drawings */
  dir:        string;
  file:       string;
  /** a link stands where the file or its folder should: nothing goes through one */
  isLink?:    (() => boolean) | undefined;
  /** throws once the blueprint went from here, by a new name or his «delete» */
  mustStand?: (() => void) | undefined;
  onStep?:    ((step: Step) => Promise<void> | void) | undefined;
  /** right before an edit is in the file: somebody works on the drawing */
  onWork?:    (() => void) | undefined;
  /** how large the page of a design's screen is; the store knows no design */
  shapeOf?:   ShapeOf;
}

export type Looked =
  | { is: 'gone' }
  | { is: 'link' }
  | (BlueprintRead & { text: string });

/** a part that is gone, as it was last known */
export interface Once {
  /** how far the corner of its section went out since; none when nobody knows where it stood */
  by?:  Pair | undefined;
  part: BlueprintPart;
}
type GivenBack = { parts: number } | { refused: string };

export type ShapeOf = (
  says: string,
) => Promise<readonly [number, number] | undefined>;
