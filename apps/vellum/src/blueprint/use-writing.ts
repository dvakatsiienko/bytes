import { useEffect, useEffectEvent, useState } from 'react';

import { readLoose } from '../../wire/index.ts';
import type { BlueprintSpot } from '../../wire/index.ts';
import type { PartDraft } from '@/blueprint/part-drafts.ts';
import {
  dropPartDraft,
  holdPartDraft,
  keepPartDraft,
  letGoOfPartDraft,
  partDraftOf,
  takeLeftDraft,
  usePartDrafts,
} from '@/blueprint/part-drafts.ts';
import { homeReads } from '@/http';
import { isPressed } from '@/outbox';

/** the one line of words this window has open in a part of this drawing; one a closed or a reloaded page left is opened again */
export const useWriting = (home: string, canWrite: boolean) => {
  const drafts = usePartDrafts();
  const [ line, setLine ] = useState<string>();
  // another drawing: its lines are its own
  if (line !== undefined && !line.startsWith(`${ home }/`)) setLine(undefined);
  const draft = line === undefined ? undefined : drafts[ line ];

  const open = (name: string) => {
    if (line !== undefined && line !== name) letGoOfPartDraft(line);
    setLine(name);
  };
  const openLeft = useEffectEvent(open);
  const isFree = canWrite && line === undefined;
  useEffect(() => {
    if (!isFree) return;
    const gone = new AbortController();
    void takeLeftDraft(home, gone.signal).then((left) => {
      if (left?.name !== undefined) openLeft(left.name);
    });

    return () => gone.abort();
  }, [ home, isFree ]);
  // a line is free for another window once this one has left the drawing
  const letGo = useEffectEvent(() => {
    if (line !== undefined) letGoOfPartDraft(line);
  });
  useEffect(() => () => letGo(), []);

  return {
    /** false when another window of his writes in it; `from`: the refused edit they stood in till now */
    begin: async (
      what: Omit<PartDraft, 'home' | 'key'>,
      from?: { id: string; isThere: () => boolean; letGo: () => void },
    ) => {
      const key = crypto.randomUUID();
      const storeId = homeReads.storeId(home);
      const name =
        what.to.is === 'old'
          ? `${ home }/part/${ what.to.part }`
          : `${ home }/new/${ from?.id ?? key }`;
      // words he typed there meanwhile are first
      if (from && isTyped(name)) return false;
      if (what.to.is !== 'old' && !from) void holdPartDraft(name);
      else if (!(await holdPartDraft(name))) return false;
      if (from && (isTyped(name) || !from.isThere())) {
        letGoOfPartDraft(name);

        return false;
      }
      if (!isTyped(name)) keepPartDraft(name, { ...what, home, key, storeId });
      if (from) {
        from.letGo();
        // a full localStorage has room for them now
        keepPartDraft(name, { ...what, home, key, storeId });
      }
      open(name);

      return true;
    },
    change: (next: Partial<Pick<PartDraft, 'refused' | 'text'>>) => {
      const now = line === undefined ? undefined : partDraftOf(line);
      if (line !== undefined && now) keepPartDraft(line, { ...now, ...next });
    },
    draft,
    /** its words are an edit by now, or he let them go; one the browser has no room for keeps them here till it is `kept` */
    end: () => {
      if (line === undefined) return;
      const now = partDraftOf(line);
      // other words of the line took their place: they are not done with
      if (now && now.key !== draft?.key) letGoOfPartDraft(line);
      else if (!now || isTyped(line)) drop(line);
      setLine(undefined);
    },
    /** what to do once the edit with these words has its place */
    kept: (key: string) => () => {
      if (line !== undefined && partDraftOf(line)?.key === key) drop(line);
    },
    line,
    /** the draft as it is this moment, in whichever render he left it; none once other words are in the line */
    now: () => {
      const now = line === undefined ? undefined : partDraftOf(line);

      return now?.key === draft?.key ? now : undefined;
    },
    /** what it stands on: the levels round it stay open meanwhile */
    spot: draft && spotOf(draft),
  };
};
/** words no edit has yet */
const isTyped = (name: string) => {
  const draft = partDraftOf(name);

  return draft !== undefined && !isPressed(draft.key);
};
const drop = (name: string) => {
  dropPartDraft(name);
  letGoOfPartDraft(name);
};
export type Writing = ReturnType<typeof useWriting>;

const spotOf = ({ to }: PartDraft): BlueprintSpot => {
  if (to.is === 'new')
    return { at: to.at, ...(to.in !== undefined && { in: to.in }) };

  if (to.is === 'old') return { part: to.part };
  const { at, in: section } = readLoose(to.from) ?? {};

  return at
    ? { at: [ ...at ], ...(section !== undefined && { in: section }) }
    : { part: to.from };
};
