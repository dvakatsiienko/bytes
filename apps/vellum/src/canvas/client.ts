import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  AwakeBoard,
  BoardOnCanvas,
  CanvasEntry,
  CanvasView,
  CopyEdit,
  HoldBody,
  SeveralEdit,
  Side,
  Theme,
} from '../../wire/index.ts';
import { canvasApi, canvasHome, DIMA } from '../../wire/index.ts';
import type { EndSet } from '@/canvas/arrow-ends.ts';
import type { NewArrow } from '@/canvas/draw-arrow.ts';
import type { ShapeTool } from '@/canvas/draw.ts';
import type { Wear } from '@/canvas/wear.ts';
import { nextLapse } from '@/clock';
import {
  api,
  HIDDEN_MS,
  homeKey,
  isMissing,
  isUnreachable,
  post,
  useFollow,
} from '@/http';
import { addPress, commentsInForce, drawnInForce, useOutbox } from '@/outbox';

const canvasOptions = (name: string) =>
  queryOptions({
    // the server is this mac: a dropped wifi changes nothing
    networkMode:                 'always',
    queryFn:                     async () => withSteps(await api<ToldOfOld>(canvasApi(name))),
    queryKey:                    homeKey(canvasHome(name)),
    refetchIntervalInBackground: true,
    retry:                       (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
  });

/** a server that runs since before this page was built says none of these */
const withSteps = ({
  added = {},
  copied = {},
  given = {},
  placedByDima = [],
  steps = { redo: false, undo: false },
  ...view
}: ToldOfOld): CanvasView => ({
  ...view,
  added,
  copied,
  given,
  placedByDima,
  steps,
});
type ToldOfOld = Omit<CanvasView, Newer> & Partial<Pick<CanvasView, Newer>>;
type Newer = 'added' | 'copied' | 'given' | 'placedByDima' | 'steps';

/** a canvas, read again whenever its file changes, comes or goes; the last good one stays while it cannot be read */
export const useCanvas = (name: string) => {
  const queryClient = useQueryClient();
  const { queryKey } = canvasOptions(name);
  const isHidden = useFollow(canvasApi(name, 'events'), () =>
    queryClient.invalidateQueries({ queryKey }),
  );

  const outbox = useOutbox();

  return useQuery({
    ...canvasOptions(name),
    select: (told) => {
      const view = drawnInForce(told, outbox, canvasHome(name));
      const { comments, count, isSending } = commentsInForce(
        view.comments,
        view.unsent,
        outbox,
        canvasHome(name),
      );

      return {
        ...view,
        comments,
        /** what he drew and the server has not told of: its number may still be another one's */
        coming: Object.keys(view.parts ?? {}).filter(
          (id) => !(id in (told.parts ?? {})),
        ),
        unsent:      count,
        unsentDrawn: isSending ? 0 : view.unsentDrawn,
      };
    },
    refetchInterval: ({ state }) =>
      isHidden ? HIDDEN_MS : nextLapse(state.data?.comments ?? []),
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
      body: { ...edit, by: DIMA, id, ...(hold === undefined ? {} : { hold }) },
      call: 'edit',
      id,
      job:  canvasHome(name),
      says: saysOf(edit),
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
  post<{ isYours: boolean }>(canvasApi(name, 'hold'), body).then(
    ({ isYours }) => isYours,
    () => true,
  );

const boardsOptions = (name: string) =>
  queryOptions({
    networkMode: 'always',
    queryFn:     () =>
      api<Record<string, BoardOnCanvas>>(canvasApi(name, 'boards')),
    // under the drawing's own key, so it is read again with it
    queryKey: [ ...homeKey(canvasHome(name)), 'boards' ],
  });

/** the design boards of a drawing, by the id of the part */
export const useBoards = (name: string, hasAny: boolean) =>
  useQuery({
    ...boardsOptions(name),
    enabled:         hasAny,
    // no job is watched for a drawing: one that goes or comes back is seen by a look
    refetchInterval: LOOK_MS,
  }).data;
const LOOK_MS = 3000;

/** he sees these boards now: the server takes their pictures, and hears it again while he looks */
export const tellInView = (
  name: string,
  ids: readonly string[],
  theme: Theme,
) =>
  post(canvasApi(name, 'boards/in-view'), { ids, theme }).catch(() => {
    // a server that is away is said elsewhere, and this is told again soon
  });

/** a key of its own for one wake of a board */
export const wakeBoard = (name: string, id: string) =>
  post<AwakeBoard>(canvasApi(name, 'boards/wake'), { id });
/** the key is dead from now on, also when it is the page that goes */
export const sleepBoard = (name: string, key: string) =>
  post(canvasApi(name, 'boards/sleep'), { key }, { keepalive: true }).catch(
    () => {
      // the keys of a server that is away died with it
    },
  );

const canvasesOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<CanvasEntry[]>('/api/canvases'),
  queryKey:    [ 'canvases' ],
});

/** the canvases of all repos, by name */
export const useCanvases = () => useQuery(canvasesOptions);

/** an empty one; what stops it is thrown, and then none is made */
export const makeCanvas = (name: string, repo: string) =>
  post('/api/canvases', { name, repo });
