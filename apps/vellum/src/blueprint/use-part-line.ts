import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { RefObject } from 'react';

import {
  applyEdit,
  closedSize,
  landingOf,
  landingRound,
  nextId,
  sizeWithWords,
} from '../../layout/index.ts';
import type { Highest, Hold, Route } from '../../layout/index.ts';
import {
  blueprintHome,
  DIMA,
  endsOn,
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import type { BlueprintPart, BlueprintView } from '../../wire/index.ts';
import { editDrawing } from '@/blueprint/client.ts';
import { wayBetween } from '@/blueprint/draw-arrow.ts';
import type { NewArrow } from '@/blueprint/draw-arrow.ts';
import { partsWithin, sizeOfNew } from '@/blueprint/draw.ts';
import type { NewShape, ShapeTool } from '@/blueprint/draw.ts';
import type { PartDraft } from '@/blueprint/part-drafts.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import { middleOf } from '@/blueprint/place.ts';
import type { Look } from '@/blueprint/typed-part';
import { useRefusedWords } from '@/blueprint/use-refused-words.ts';
import type { Writing } from '@/blueprint/use-writing.ts';
import { READABLE } from '@/blueprint/view.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import { outboxNow, refusedBefore, throwAway } from '@/outbox';
import type { Round } from '@/outbox';

/**
 * What becomes of the words he types in a part once he leaves their line: a new shape and its first words are one edit, and so
 * are new words for an old one. Over words that changed under his, or a part that is gone, he is asked first.
 */
export const usePartLine = (given: Given) => {
  const { drawn, file, name, open, openIds, selected, writing } = given;
  const { draft } = writing;
  useRefusedWords(name, writing, given.isBusy);
  /** where a shape he let go of was seen, till a level opens or closes */
  const [ made, setMade ] = useState<{
    off:     Pair;
    openIds: string;
    to:      Pair;
  }>();
  const now = draft && seenOf(draft, given, made);
  const [ last, setLast ] = useState<{ line: string | undefined; rect: Rect }>();
  if (now && (last?.line !== writing.line || !isSameRect(last?.rect, now)))
    setLast({ line: writing.line, rect: now });
  // what it stood in can go under his words: they stay where they were
  const rect =
    now ?? (draft && last?.line === writing.line ? last?.rect : undefined);

  const { newRef } = given;
  // once the server told its number it is picked, but for something he picked meanwhile
  const pickNew = useEffectEvent(() => {
    const { edit, on } = newRef.current ?? {};
    const part = edit === undefined ? undefined : given.added?.[ edit ];
    if (part === undefined) return;
    newRef.current = undefined;
    if (selected === on && file.has(part)) given.onMade(part);
  });
  useEffect(() => pickNew(), [ given.added ]);

  const saveNew = (
    { at: drawnAt, in: into, key, kind, size, round, text }: Made,
    seenAt: Rect,
    shouldPick: boolean,
  ) => {
    const around = into === undefined ? DESK : drawn.rects.get(into);
    const section = around ? into : undefined;
    const off = around
      ? [ seenAt.x - around.x, seenAt.y - around.y ]
      : [ Math.round(seenAt.x), Math.round(seenAt.y) ];
    const own = sizeOfNew(kind, text, size);
    /** by the words of its title */
    const grown = (round?.size ?? own).map(
      (side, axis) =>
        side + (own[ axis ] ?? 0) - (size?.[ axis ] ?? own[ axis ] ?? 0),
    ) as Pair;
    const wanted = {
      at:   off as Pair,
      id:   nextId(new Map(file), kind, given.highest),
      section,
      size: [ seenAt.w, seenAt.h ] as Pair,
    };
    // it is the one he drew, whatever an agent did meanwhile: a part that went elsewhere is not in it any more
    const isRound = round && drawnAt && section === into;
    const within = new Set(
      isRound ? partsWithin(drawn, file, seenAt, section) : [],
    );
    const landing = isRound
      ? landingRound(
          file,
          open,
          { ...wanted, takes: round.takes.filter((one) => within.has(one)) },
          drawn.seen,
        )
      : landingOf(file, open, wanted, drawn.seen);
    const { hold } = landing;
    const isAsDrawn =
      !isRound ||
      (landing.at.join() === drawnAt.join() &&
        // a level opened or closed meanwhile, in another tab too, makes it another size
        landing.size.every((side, axis) => side === grown[ axis ]) &&
        round.takes.every((one) => within.has(one)));
    const at = isAsDrawn ? landing.at : drawnAt;
    if (isAsDrawn) given.holdStill(hold);
    const edit = editDrawing(
      name,
      {
        does: 'add',
        kind,
        part: {
          at,
          size: isRound ? (isAsDrawn ? landing.size : grown) : own,
          text,
          ...(section !== undefined && { in: section }),
        },
        // with none it still takes in the ends that go nowhere yet
        ...(kind === 'section' &&
          size && { takes: isRound ? [ ...round.takes ] : [] }),
      },
      { id: key, onKept: writing.kept(key) },
    );
    if (shouldPick) newRef.current = { edit, on: selected };
  };
  const saveArrow = (
    { from, fromAt, line, to, toAt }: NewArrow,
    text: string,
    key: string,
    shouldPick: boolean,
  ) => {
    const part = {
      from,
      to,
      ...(fromAt && { fromAt }),
      ...(line && { line }),
      ...(toAt && { toAt }),
      ...(text !== '' && { text }),
    };
    editDrawing(
      name,
      { does: 'add', kind: 'arrow', part },
      { id: key, onKept: writing.kept(key) },
    );
    if (shouldPick) newRef.current = { edit: key, on: selected };
  };
  const saveOld = (
    id: string,
    part: BlueprintPart,
    text: string,
    key: string,
  ) => {
    // nobody would find a text with no words again
    if (text === '' && kindOf(id) === 'text')
      return given.onEmptied(id, part.text ?? '');
    const size = sizeWithWords(file, id, part, { ...lettersIn(part), text });
    const set = { text: text === '' && isArrow(part) ? null : text };
    const was = part.text ?? '';
    if (openIds && size) {
      const then = applyEdit(
        new Map(file),
        { by: DIMA, does: 'change', id: 'his', part: id, set, was },
        {},
      );
      if ('blueprint' in then)
        given.holdStill(drawn.seen.after(then.blueprint).hold());
    }
    editDrawing(
      name,
      { does: 'change', part: id, set, was },
      { id: key, onKept: writing.kept(key) },
    );
  };

  /** he said what becomes of them: the refused ones they were built on are done with too, and only then */
  const settle = ({ to }: PartDraft) => {
    if (to.is === 'old')
      for (const press of refusedBefore(
        outboxNow().presses,
        blueprintHome(name),
        to,
      ))
        throwAway(press);
    writing.end();
  };
  const leave = (isByKey: boolean) => {
    const typed = writing.now();
    if (!typed) return;
    const { key, to } = typed;
    const isAsItWas = to.is === 'old' && typed.text === to.was;
    const text = isAsItWas
      ? typed.text
      : typed.text.trim() === ''
        ? ''
        : typed.text.trimEnd();
    if (to.is === 'new') {
      if (text !== '' && askOf(typed, file)) return;
      if (rect && (text !== '' || to.kind !== 'text'))
        saveNew({ ...to, key, text }, rect, isByKey);
    } else if (to.is === 'arrow') {
      if (text !== '' && askOf(typed, file)) return;
      // with no words it goes as an arrow of the file does whose end is deleted
      if (areThere(to, file)) saveArrow(to, text, key, isByKey);
    } else if (text !== to.was) {
      const part = file.get(to.part);
      if (askOf(typed, file)) return;
      if (part && text !== (part.text ?? '')) saveOld(to.part, part, text, key);
      settle(typed);
    }
    writing.end();
    if (isByKey) given.toDesk();
  };
  const ask = draft && askOf(draft, file);

  return {
    /** the two parts he joined, with no words yet; by keys he goes on from the part he is on */
    addArrow: (ends: NewArrow, isByKey: boolean) =>
      saveArrow(ends, '', crypto.randomUUID(), !isByKey),
    /** the shape he let go of: a text has a line at once, any other its words by a double press */
    addNew: (shape: NewShape) => {
      const { off, to } = newOf(shape);
      const seenAt = { off, openIds, to: to.at };
      const rect = seenOf({ text: '', to }, given, seenAt);
      if (shape.kind === 'text') {
        setMade(seenAt);
        void writing.begin({ text: '', to });
      } else if (rect)
        saveNew({ ...to, key: crypto.randomUUID(), text: '' }, rect, true);
    },
    /** false when another window of his has it open */
    beginOld: (id: string) => {
      const was = file.get(id)?.text ?? '';

      return writing.begin({ text: was, to: { is: 'old', part: id, was } });
    },
    /** the part whose words stand in the line, and not in it */
    hidden:
      draft?.to.is === 'old' &&
      isTile(file.get(draft.to.part), draft.to.part, open) &&
      !isGround(drawn, draft.to.part)
        ? draft.to.part
        : undefined,
    leave,
    /** where the line of a part stands that was gone before this page came */
    standAt: ({ x, y }: Point) => {
      if (!draft || rect) return;
      const [ w, h ] = sizeOfNew('text', draft.text);
      setLast({
        line: writing.line,
        rect: { h, w, x: x - w / 2, y: y - h / 2 },
      });
    },
    line: draft &&
      rect && {
        ask:
          ask === 'gone'
            ? {
                drop:   'let them go',
                keep:   'put them into a new one',
                onDrop: () => settle(draft),
                onKeep: () => {
                  const { key, text, to } = draft;
                  const kind = to.is === 'old' ? kindOf(to.part) : 'arrow';
                  saveNew(
                    {
                      key,
                      kind:
                        kind === 'arrow' || kind === 'screen' ? 'text' : kind,
                      text: text.trimEnd(),
                    },
                    rect,
                    true,
                  );
                  settle(draft);
                  given.toDesk();
                },
                says:
                  draft.to.is === 'arrow'
                    ? 'a part it joins was deleted while you typed'
                    : 'this part was deleted while you typed',
              }
            : ask === 'changed'
              ? {
                  drop:   'take those',
                  keep:   'keep mine',
                  onDrop: () => settle(draft),
                  onKeep: () => {
                    const { key, text, to } = draft;
                    const part = partOf(draft, file);
                    if (to.is !== 'old' || !part) return;
                    saveOld(to.part, part, text.trimEnd(), key);
                    settle(draft);
                    given.toDesk();
                  },
                  says: `its words were changed while you typed: «${ partOf(draft, file)?.text ?? '' }»`,
                }
              : ask === 'refused'
                ? {
                    drop:   'let them go',
                    keep:   'try again',
                    onDrop: () => settle(draft),
                    onKeep: () => {
                      writing.change({ refused: undefined });
                      leave(true);
                    },
                    says: `not saved: ${ draft.refused ?? '' }`,
                  }
                : undefined,
        label:
          draft.to.is === 'old'
            ? `words of the ${ kindOf(draft.to.part) }`
            : `words of the new ${ draft.to.is === 'new' ? draft.to.kind : draft.to.line ? 'line' : 'arrow' }`,
        isQuiet: draft.refused !== undefined,
        look:    lookOf(draft, given),
        wears:   draft.to.is === 'old' ? file.get(draft.to.part) : undefined,
        rect,
        text:    draft.text,
      },
  };
};

/** the arrow he drew, while he writes on it and it is in no file yet; of it he is to see where the line is, for its ends may be far apart */
export const useNewArrow = (drawn: Drawn, draft: PartDraft | undefined) => {
  const joins = draft?.to.is === 'arrow' ? draft.to : undefined;

  return useMemo(() => {
    const way = joins && wayBetween(drawn, joins);
    const rect = onArrow(way, '');

    return (
      way &&
      rect && {
        ends:   [],
        isLine: joins.line === 'plain',
        target: { least: READABLE, rect },
        way,
      }
    );
  }, [ drawn, joins ]);
};

const partOf = ({ to }: PartDraft, file: Parts) =>
  to.is === 'old' ? file.get(to.part) : undefined;

/** he typed over words that are not there any more, or in a part that is not, or the server took them not */
const askOf = ({ refused, text, to }: PartDraft, file: Parts) => {
  const orRefused = refused === undefined ? undefined : 'refused';
  if (to.is === 'new') return orRefused;
  if (to.is === 'arrow')
    return text.trim() === '' || areThere(to, file) ? orRefused : 'gone';
  if (text === to.was) return undefined;
  const part = file.get(to.part);
  if (!part) return 'gone';
  const now = part.text ?? '';

  return now !== to.was && now !== text ? 'changed' : orRefused;
};

/** others stand on this box, and stay in sight while he types */
const isGround = ({ grounds }: Drawn, id: string) =>
  kindOf(id) === 'box' && grounds.has(id);

const areThere = (arrow: NewArrow, file: Parts) =>
  endsOn(arrow).every((id) => file.has(id));

/** all of it is hidden while its words stand in the line; a section shows on, and so does an arrow */
const isTile = (
  part: BlueprintPart | undefined,
  id: string,
  open: ReadonlySet<string>,
) =>
  isPlaced(part) &&
  (kindOf(id) !== 'section' || (isLevel(part) && !open.has(id)));

const lookOf = (
  { to }: PartDraft,
  { drawn, file, open }: Pick<Given, 'drawn' | 'file' | 'open'>,
): Look => {
  if (to.is === 'new') return to.round ? 'around' : to.kind;
  if (to.is === 'arrow') return 'arrow';
  const part = file.get(to.part);
  const kind = kindOf(to.part);
  if (kind === 'section')
    return isTile(part, to.part, open)
      ? 'level'
      : isLevel(part)
        ? 'opened'
        : 'title';
  if (kind === 'screen') return 'box';
  if (isGround(drawn, to.part)) return 'ground';

  return (part && 'look' in part && part.look) || kind;
};

/** the shape he drew as a draft has it, and how far from the corner of what it is in he saw it */
const newOf = ({
  at,
  in: into,
  isUsual,
  kind,
  landing,
  ...shape
}: NewShape) => {
  const around = shape.into ?? DESK;

  return {
    off: [ landing.x - around.x, landing.y - around.y ] as Pair,
    to:  {
      at,
      in:   into,
      is:   'new' as const,
      kind,
      size: isUsual && shape.takes.length === 0 ? undefined : shape.size,
      ...(shape.takes.length > 0 && {
        round: { size: shape.fileSize, takes: shape.takes },
      }),
    },
  };
};

/** where the line stands, on the canvas; none while what it stands in is not there */
const seenOf = (
  { text, to }: Pick<PartDraft, 'text' | 'to'>,
  {
    drawn,
    file,
    newArrow,
    openIds,
  }: Pick<Given, 'drawn' | 'file' | 'newArrow' | 'openIds'>,
  made: { off: Pair; openIds: string; to: Pair } | undefined,
): Rect | undefined => {
  const { rects, routes, seen } = drawn;
  if (to.is === 'new') {
    const around = to.in === undefined ? DESK : rects.get(to.in);
    if (!around) return undefined;
    const isHere = made?.openIds === openIds && made.to.join() === to.at.join();
    const [ x, y ] = isHere ? made.off : seen.seenAt(to.in, to.at);
    const times = to.in === undefined && to.kind !== 'section' ? seen.times : 1;
    const [ w, h ] = sizeOfNew(to.kind, text, to.size);

    return {
      h: Math.ceil(h * times),
      w: Math.ceil(w * times),
      x: around.x + x,
      y: around.y + y,
    };
  }
  if (to.is === 'arrow') return onArrow(newArrow?.way, text);
  const part = file.get(to.part);
  if (!part) return undefined;
  if (isArrow(part)) return onArrow(routes.get(seen.drawnAs(to.part)), text);
  const rect = rects.get(to.part);
  if (!rect) return undefined;
  // a section that shows what it holds, or a box others stand on, has its words above all of it
  if (
    isGround(drawn, to.part) ||
    (kindOf(to.part) === 'section' && !isLevel(part))
  )
    return { ...rect, h: Math.min(rect.h, TITLE_H) };
  const [ w, h ] =
    sizeWithWords(file, to.part, part, { ...lettersIn(part), text }) ??
    part.size;

  return {
    ...rect,
    h: isLevel(part)
      ? Math.min(rect.h, closedSize({ ...lettersIn(part), text })[ 1 ])
      : (rect.h * h) / part.size[ 1 ],
    w: isLevel(part) ? rect.w : (rect.w * w) / part.size[ 0 ],
  };
};
/** where the words of an arrow stand, or will */
const onArrow = (route: Route | undefined, text: string): Rect | undefined => {
  const words = route?.words;
  const middle = words
    ? { x: words.x + words.w / 2, y: words.y + words.h / 2 }
    : middleOf(route);
  const [ w, h ] = sizeOfNew('text', text);

  return (
    middle && { h, w: w + 16, x: middle.x - w / 2 - 8, y: middle.y - h / 2 }
  );
};
const lettersIn = (part: BlueprintPart) =>
  'letters' in part ? { letters: part.letters } : {};
const TITLE_H = 40;

const isSameRect = (one: Rect | undefined, { h, w, x, y }: Rect) =>
  one?.x === x && one.y === y && one.w === w && one.h === h;
const DESK: Rect = { h: 0, w: 0, x: 0, y: 0 };
type Pair = [number, number];

interface Made {
  at?:    Pair | undefined;
  in?:    string | undefined;
  key:    string;
  kind:   ShapeTool;
  size?:  Pair | undefined;
  round?: Round | undefined;
  text:   string;
}

/** what he made last with a tool, till he picks anything himself */
export interface NewPart {
  /** until the server told its number */
  edit?: string;
  /** what was picked as he made it, then itself */
  on:    string | undefined;
}

interface Given {
  added:     BlueprintView[ 'added' ] | undefined;
  drawn:     Drawn;
  file:      Parts;
  highest:   Highest;
  /** nothing else moves for it, beside an open level */
  holdStill: (hold: Hold) => void;
  /** he has a part in his hand, a tool, the comment pointer or a running screen: no line opens by itself */
  isBusy:    boolean;
  name:      string;
  newArrow:  ReturnType<typeof useNewArrow>;
  newRef:    RefObject<NewPart | undefined>;
  /** he took the last word out of a text */
  onEmptied: (id: string, was: string) => void;
  /** the shape he made last is in the file */
  onMade:    (id: string) => void;
  open:      ReadonlySet<string>;
  openIds:   string;
  selected:  string | undefined;
  toDesk:    () => void;
  writing:   Writing;
}
