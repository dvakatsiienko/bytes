/**
 * The path is the place: `/speak/ask/2` opens an ask, `/speak/board/Main`
 * frames a board, `/speak/comments` lists the comments and `/speak/comment/5` opens one, anything else is the overview.
 * `/canvas` lists the canvases, `/canvas/map` is one and `/canvas/map/b4` a part of it, so no job can be named canvas. The page and
 * the command both write these links.
 */
export const parseRoute = (path: string): Route => {
  const [ , name = '', kind, rest = '' ] = path.split('/');
  if (name === CANVAS)
    return kind
      ? { canvas: textOf(kind), kind: 'canvas', part: rest || undefined }
      : { kind: 'canvases' };
  const job = textOf(name);
  if (kind === 'ask' && ONLY_DIGITS.test(rest))
    return { ask: `ask-${ rest }`, job, kind: 'ask' };
  if (kind === 'comment' && ONLY_DIGITS.test(rest))
    return { comment: Number(rest), job, kind: 'comment' };
  if (kind === 'comments') return { job, kind: 'comments' };
  if (kind === 'board' && rest)
    return { board: textOf(rest), job, kind: 'board' };

  return { job, kind: 'overview' };
};

/** a part no link of ours would hold stays as it is, and names nothing */
const textOf = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export const jobPath = (job: string) => `/${ encodeURIComponent(job) }`;

export const askPath = (job: string, askId: string) =>
  `${ jobPath(job) }/ask/${ askId.replace(ASK_PREFIX, '') }`;

export const boardPath = (job: string, board: string) =>
  `${ jobPath(job) }/board/${ encodeURIComponent(board) }`;

/** the list of comments, and one of them open on its element */
export const commentsPath = (job: string) => `${ jobPath(job) }/comments`;
export const commentPath = (job: string, comment: number) =>
  `${ jobPath(job) }/comment/${ comment }`;

export const askIdOf = (route: Route) =>
  route.kind === 'ask' ? route.ask : undefined;

const ONLY_DIGITS = /^\d+$/u;
const ASK_PREFIX = /^ask-/u;

/** the first part of a canvas's path, and so no job's name */
export const CANVAS = 'canvas';

export type Route =
  | { canvas: string; kind: 'canvas'; part: string | undefined }
  | { kind: 'canvases' }
  | JobRoute;

export type JobRoute =
  | { kind: 'ask'; ask: string; job: string }
  | { kind: 'board'; board: string; job: string }
  | { kind: 'comment'; comment: number; job: string }
  | { kind: 'comments'; job: string }
  | { kind: 'overview'; job: string };

/** the api of one job; `''` is the job itself */
export const jobApi = (job: string, call = '') =>
  `/api/jobs/${ encodeURIComponent(job) }${ call && `/${ call }` }`;

/** where a job's board files are served: the boards ask for their assets beside them */
export const boardFiles = (job: string) =>
  `/boards/${ encodeURIComponent(job) }/`;

/** the api of one canvas; `''` is the canvas itself */
export const canvasApi = (name: string, call = '') =>
  `/api/canvases/${ encodeURIComponent(name) }${ call && `/${ call }` }`;

export const canvasesPath = `/${ CANVAS }`;
/** a canvas, or one part of it */
export const canvasPath = (name: string, part?: string) =>
  `${ canvasesPath }/${ encodeURIComponent(name) }${ part === undefined ? '' : `/${ part }` }`;

/** the list of a canvas's comments, and one of them open on its part */
export const canvasCommentsPath = (name: string) =>
  `${ canvasPath(name) }/comments`;
export const canvasCommentPath = (name: string, comment: number) =>
  `${ canvasPath(name) }/comment/${ comment }`;

/** a canvas with nothing over it, put where a picture of it needs it: `?picture=<x>,<y>,<scale>` */
export const picturePath = (name: string, { scale, x, y }: PictureView) =>
  `${ canvasPath(name) }?picture=${ [ x, y, scale ].join() }`;
export const pictureIn = (search: string): PictureView | undefined => {
  const [ x, y, scale ] = (new URLSearchParams(search).get('picture') ?? '')
    .split(',')
    .map(Number);

  return x !== undefined && y !== undefined && scale !== undefined && scale > 0
    ? { scale, x, y }
    : undefined;
};

export interface PictureView {
  scale: number;
  x:     number;
  y:     number;
}
