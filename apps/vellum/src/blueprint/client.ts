import { queryOptions, useQuery } from '@tanstack/react-query';

import type {
  AwakeScreen,
  BlueprintEntry,
  BlueprintView,
  CopyEdit,
  DeletedBlueprint,
  HoldBody,
  ScreenOnBlueprint,
  SeveralEdit,
  Side,
  Theme,
} from '../../wire/index.ts';
import {
  blueprintApi,
  blueprintHome,
  DIMA,
  homeBefore,
  STORE_ID,
} from '../../wire/index.ts';
import type { EndSet } from '@/blueprint/arrow-ends.ts';
import type { NewArrow } from '@/blueprint/draw-arrow.ts';
import type { ShapeTool } from '@/blueprint/draw.ts';
import type { Wear } from '@/blueprint/wear.ts';
import { nextLapse } from '@/clock';
import { setDraftsAside } from '@/drafts';
import {
  api,
  homeKey,
  isMissing,
  isUnreachable,
  nextLook,
  numbered,
  post,
  queryClient,
  useFollow,
} from '@/http';
import {
  addPress,
  commentsInForce,
  drawnInForce,
  setPressesAside,
  useOutbox,
} from '@/outbox';

const blueprintOptions = (name: string) =>
  queryOptions({
    // the server is this mac: a dropped wifi changes nothing
    networkMode: 'always',
    queryFn:     () =>
      numbered(async () => {
        const view = await api<BlueprintView>(blueprintApi(name));
        setAside(view);

        return view;
      }),
    queryKey:                    homeKey(blueprintHome(name)),
    refetchIntervalInBackground: true,
    retry:                       (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
  });

/** before the page draws it: what he typed or pressed on an earlier drawing of that name is not for this one */
const setAside = ({
  name,
  storeId,
}: Pick<BlueprintEntry, 'name' | 'storeId'>) => {
  if (storeId === undefined) return;
  const home = blueprintHome(name);
  setDraftsAside(home, homeBefore(home), storeId);
  setPressesAside(home, storeId, `there is another ${ name } by now`);
};

/** a blueprint, read again whenever its file changes, comes or goes; the last good one stays while it cannot be read */
export const useBlueprint = (name: string) => {
  const { queryKey } = blueprintOptions(name);
  const isHidden = useFollow(blueprintApi(name, 'events'), () =>
    queryClient.invalidateQueries({ queryKey }),
  );

  const outbox = useOutbox();

  return useQuery({
    ...blueprintOptions(name),
    select: (told) => {
      const view = drawnInForce(told, outbox, blueprintHome(name));
      const { comments, count, isSent } = commentsInForce(
        view,
        outbox,
        blueprintHome(name),
      );
      const { asked: _asked, ...shown } = view;

      return {
        ...shown,
        comments,
        /** what he drew and the server has not told of: its number may still be another one's */
        coming: Object.keys(view.parts ?? {}).filter(
          (id) => !(id in (told.parts ?? {})),
        ),
        unsent:      count,
        unsentDrawn: isSent ? 0 : view.unsentDrawn,
      };
    },
    refetchInterval: ({ state }) =>
      nextLook(state.error, isHidden, nextLapse(state.data?.comments ?? [])),
  });
};

/** an edit of his: it shows at once, and goes to the file as soon as the server takes it */
export const editDrawing = (
  name: string,
  edit: HisWork,
  /** `hold`: the one it ends; `onKept`: the browser or the server has it, so the line its words came from can go */
  {
    hold,
    id = crypto.randomUUID(),
    onKept,
  }: {
    hold?:   string | undefined;
    id?:     string;
    onKept?: (() => void) | undefined;
  } = {},
) => {
  addPress(
    {
      body:   { ...edit, by: DIMA, id, ...(hold === undefined ? {} : { hold }) },
      call:   'edit',
      id,
      design: blueprintHome(name),
      says:   saysOf(edit),
      text:   wordsOf(edit),
    },
    onKept,
  );

  return id;
};
const saysOf = (edit: HisWork) => {
  if (edit.does === 'add') return `a new ${ edit.kind }`;
  if (edit.does === 'copy') return `a copy of ${ edit.roots.length } parts`;
  if (edit.does === 'several')
    return `${ edit.edits[ 0 ]?.does } ${ edit.edits.length } parts`;

  return 'part' in edit ? `${ edit.does } ${ edit.part }` : edit.does;
};
/** a list has the edit alone to show, where its drawing is gone */
const wordsOf = (edit: HisWork) =>
  (edit.does === 'change' && 'text' in edit.set && edit.set.text) ||
  (edit.does === 'add' && edit.part.text) ||
  undefined;
type HisWork =
  | {
      does: 'add';
      kind: ShapeTool;
      part: {
        at:   [number, number];
        in?:  string;
        size: [number, number];
        text: string;
      };
      /** the parts he drew a section round */
      takes?: string[];
    }
  | {
      does: 'add';
      kind: 'arrow';
      part: NewArrow & { text?: string };
    }
  | { at: [number, number]; does: 'move'; in: string | null; part: string }
  /** `was`: he emptied it, and saw these words */
  | { does: 'delete'; part: string; was?: string | undefined }
  | {
      does: 'change';
      part: string;
      /** null takes the words off an arrow */
      set:  { text: string | null };
      was:  string;
    }
  | {
      does: 'change';
      part: string;
      set:  EndSet | Wear;
    }
  /** all the parts he had picked, each with how he saw it */
  | Pick<SeveralEdit, 'does' | 'edits' | 'saw'>
  | Pick<CopyEdit, 'does' | 'parts' | 'roots'>
  | { does: 'resize'; part: string; side: Side; size: [number, number] }
  /** `edit`: that one, else his last */
  | { does: 'redo' | 'undo'; edit?: string };

/** he has this part in his hand, or has it no more; false when another page of his does. A server that is away hears the next one */
export const signHold = (name: string, body: HoldBody) =>
  post<{ isYours: boolean }>(blueprintApi(name, 'hold'), body).then(
    ({ isYours }) => isYours,
    () => true,
  );

const screensOptions = (name: string) =>
  queryOptions({
    networkMode: 'always',
    queryFn:     () =>
      api<Record<string, ScreenOnBlueprint>>(blueprintApi(name, 'screens')),
    // under the drawing's own key, so it is read again with it
    queryKey: [ ...homeKey(blueprintHome(name)), 'screens' ],
  });

/** the screens of designs of a drawing, by the id of the part */
export const useScreens = (name: string, hasAny: boolean) =>
  useQuery({
    ...screensOptions(name),
    enabled:         hasAny,
    // no design is watched for a drawing: one that goes or comes back is seen by a look
    refetchInterval: LOOK_MS,
  }).data;
const LOOK_MS = 3000;

/** he sees these screens now: the server takes their pictures, and hears it again while he looks */
export const tellInView = (
  name: string,
  ids: readonly string[],
  theme: Theme,
) =>
  post(blueprintApi(name, 'screens/in-view'), { ids, theme }).catch(() => {
    // a server that is away is said elsewhere, and this is told again soon
  });

/** a key of its own for one wake of a screen */
export const wakeScreen = (name: string, id: string) =>
  post<AwakeScreen>(blueprintApi(name, 'screens/wake'), { id });
/** the key is dead from now on, also when it is the page that goes */
export const sleepScreen = (name: string, key: string) =>
  post(blueprintApi(name, 'screens/sleep'), { key }, { keepalive: true }).catch(
    () => {
      // the keys of a server that is away died with it
    },
  );

const blueprintsOptions = queryOptions({
  networkMode: 'always',
  queryFn:     async () => {
    const all = await api<BlueprintEntry[]>('/api/blueprints');

    // of two that share a name neither is known to be the other's later one
    for (const one of all) if (!one.why) setAside(one);

    return all;
  },
  queryKey: [ 'blueprints' ],
});

/** the blueprints of all repos, by name; no stream tells of one that an agent makes, so an open list looks */
export const useBlueprints = () =>
  useQuery({ ...blueprintsOptions, refetchInterval: LOOK_MS });

/** the ones he deleted, the last one first; read again with the list, whose key it is under */
export const useDeletedBlueprints = () =>
  useQuery({ ...deletedOptions, refetchInterval: LOOK_MS });
const deletedOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<DeletedBlueprint[]>('/api/deleted-blueprints'),
  queryKey:    [ ...blueprintsOptions.queryKey, 'deleted' ],
});

/** an empty one; what stops it is thrown, and then none is made */
export const makeBlueprint = (name: string, repo: string) =>
  post('/api/blueprints', { name, repo }).catch(async (error: unknown) => {
    // somebody took the name, or deleted what had it; one that is made has a page to go to at once
    await queryClient.invalidateQueries(blueprintsOptions);
    throw error;
  });

/**
 * What stops any of these is thrown. The list is read again all the same: a server that went away may have done it.
 * A rename and a delete give what their undo names the drawing by, so it touches no later one of that name.
 */
export const renameBlueprint = async (
  name: string,
  to: string,
  undoes?: string,
) => {
  const done = await changing(() =>
    post<{ undoes: string }>(
      blueprintApi(name, 'rename'),
      { to, undoes },
      asListed(name),
    ),
  );
  forget(name);

  return done.undoes;
};
export const deleteBlueprint = async (
  name: string,
  /** before the list is read again, which has it among the deleted ones then */
  onDone: (undoes: string) => void,
) => {
  await changing(async () => {
    const { undoes } = await post<{ undoes: string }>(
      blueprintApi(name, 'delete'),
      {},
      asListed(name),
    );
    // an undo pressed at once finds its name free
    queryClient.setQueryData(blueprintsOptions.queryKey, (all) =>
      all?.filter((one) => one.name !== name),
    );
    onDone(undoes);
  });
  forget(name);
};
export const isTaken = (name: string) =>
  queryClient
    .getQueryData(blueprintsOptions.queryKey)
    ?.some((one) => one.name === name) === true;
/** `name`: the folder it lies in, or before the list told it the name it had. Gives the name it has now */
export const recoverDeleted = async (
  name: string,
  undoes: string,
  to?: string,
) => {
  // no line offers it a second time while it is on its way; the read after it has it again if it stayed. With a name he types his line stays till the server took it
  if (to === undefined)
    queryClient.setQueryData(deletedOptions.queryKey, (all) =>
      all?.filter((one) => one.undoes !== undoes),
    );

  const back = await changing(() =>
    post<{ name: string }>(blueprintApi(name, 'recover'), {
      name: 'last',
      to,
      undoes,
    }),
  );

  return back.name;
};
/** a deleted one takes another name in the archive; no repo hears of it */
export const renameDeleted = async (
  { folder, undoes }: Pick<DeletedBlueprint, 'folder' | 'undoes'>,
  to: string,
) => {
  await changing(() =>
    post(blueprintApi(folder, 'rename-deleted'), { to, undoes }),
  );
};
/** the one whose card he sees */
const asListed = (name: string) => {
  const storeId = queryClient
    .getQueryData(blueprintsOptions.queryKey)
    ?.find((one) => one.name === name)?.storeId;

  return storeId === undefined
    ? undefined
    : { headers: { [ STORE_ID ]: storeId } };
};
const changing = async <T>(change: () => Promise<T>) => {
  try {
    return await change();
  } finally {
    await queryClient.invalidateQueries(blueprintsOptions);
  }
};
/** a link to the old name says that there is none, not what was there a moment ago */
const forget = (name: string) =>
  queryClient.removeQueries({ queryKey: homeKey(blueprintHome(name)) });
