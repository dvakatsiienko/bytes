/**
 * The path is the place: `/speak/ask/2` opens an ask, `/speak/screen/Main`
 * frames a screen, `/speak/comments` lists the comments and `/speak/comment/5` opens one, anything else is the overview.
 * `/canvas` lists the canvases, `/canvas/map` is one and `/canvas/map/b4` a part of it, so no job can be named canvas; its comments have
 * the same two places as a job's, `/canvas/map/comments` and `/canvas/map/comment/5`. The page and
 * the command both write these links.
 */
export const parseRoute = (path: string): Route => {
  const [ , name = '', kind, rest = '', number = '' ] = path.split('/');
  if (name === CANVAS) {
    if (!kind) return { kind: 'canvases' };
    const canvas = textOf(kind);
    if (rest === 'comments') return { canvas, kind: 'canvas comments' };
    if (rest === 'comment' && ONLY_DIGITS.test(number))
      return { canvas, comment: Number(number), kind: 'canvas comments' };

    return { canvas, kind: 'canvas', part: rest || undefined };
  }
  const job = textOf(name);
  if (kind === 'ask' && ONLY_DIGITS.test(rest))
    return { ask: `ask-${ rest }`, job, kind: 'ask' };
  if (kind === 'comment' && ONLY_DIGITS.test(rest))
    return { comment: Number(rest), job, kind: 'comment' };
  if (kind === 'comments') return { job, kind: 'comments' };
  if (kind === 'screen' && rest)
    return { screen: textOf(rest), job, kind: 'screen' };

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

/** what a screen is called in a link: its file, less what every screen's file ends on */
export const screenNameOf = (file: string) => file.replace(/\.dc\.html$/u, '');

export const screenPath = (job: string, screen: string) =>
  `${ jobPath(job) }/screen/${ encodeURIComponent(screen) }`;

/**
 * Where comments are said: a job by its name, a canvas as `canvas/<name>`, which
 * no folder can be called. What is typed and not saved goes by it too.
 */
export const canvasHome = (name: string) => `${ CANVAS }/${ name }`;
const canvasIn = (home: string) =>
  home.startsWith(`${ CANVAS }/`) ? home.slice(CANVAS.length + 1) : undefined;

/** the list of comments, and one of them open on its element */
export const commentsPath = (home: string) => `${ homePath(home) }/comments`;
export const commentPath = (home: string, comment: number) =>
  `${ homePath(home) }/comment/${ comment }`;
const homePath = (home: string) => {
  const canvas = canvasIn(home);

  return canvas === undefined ? jobPath(home) : canvasPath(canvas);
};

export const askIdOf = (route: Route) =>
  route.kind === 'ask' ? route.ask : undefined;

const ONLY_DIGITS = /^\d+$/u;
const ASK_PREFIX = /^ask-/u;

/** the first part of a canvas's path, and so no job's name */
export const CANVAS = 'canvas';

export type Route =
  | { canvas: string; kind: 'canvas'; part: string | undefined }
  /** the list of them, or one open on its part */
  | { canvas: string; comment?: number; kind: 'canvas comments' }
  | { kind: 'canvases' }
  | JobRoute;

export type JobRoute =
  | { kind: 'ask'; ask: string; job: string }
  | { kind: 'screen'; screen: string; job: string }
  | { kind: 'comment'; comment: number; job: string }
  | { kind: 'comments'; job: string }
  | { kind: 'overview'; job: string };

/** the api of one job; `''` is the job itself */
export const jobApi = (job: string, call = '') =>
  `/api/jobs/${ encodeURIComponent(job) }${ call && `/${ call }` }`;

/** the api of the job or the canvas a comment is said on */
export const homeApi = (home: string, call: string) => {
  const canvas = canvasIn(home);

  return canvas === undefined ? jobApi(home, call) : canvasApi(canvas, call);
};

/** a picture dima added to his words there: the page puts it there and shows it from there */
export const addedPicture = (home: string, name: string) =>
  homeApi(home, `pictures/${ name }`);

/** where a job's screen files are served: the screens ask for their assets beside them. The seal is the server's: no other site can make this address up */
export const screenFiles = (job: string, seal: string) =>
  `/screens/${ encodeURIComponent(job) }/${ seal }/`;

/** a file of a screen that is awake on a canvas, under the key of that wake */
export const awakePath = (key: string, file: string) =>
  `/awake/${ key }/${ encodeURIComponent(file) }`;

/** the api of one canvas; `''` is the canvas itself */
export const canvasApi = (name: string, call = '') =>
  `/api/canvases/${ encodeURIComponent(name) }${ call && `/${ call }` }`;

export const canvasesPath = `/${ CANVAS }`;
/** a canvas, or one part of it */
export const canvasPath = (name: string, part?: string) =>
  `${ canvasesPath }/${ encodeURIComponent(name) }${ part === undefined ? '' : `/${ part }` }`;

/** a canvas with nothing over it, put where a picture of it needs it: `?picture=<x>,<y>,<scale>`, and `&open=s1,s2` */
export const picturePath = (name: string, { open, scale, x, y }: PictureView) =>
  `${ canvasPath(name) }?picture=${ [ x, y, scale ].join() }${ open.length > 0 ? `&open=${ open.join() }` : '' }`;
export const pictureIn = (search: string): PictureView | undefined => {
  const asked = new URLSearchParams(search);
  const [ x, y, scale ] = (asked.get('picture') ?? '').split(',').map(Number);
  const open = asked.get('open')?.split(',') ?? [];

  return x !== undefined && y !== undefined && scale !== undefined && scale > 0
    ? { open, scale, x, y }
    : undefined;
};

export interface PictureView {
  /** the levels it shows open */
  open:  readonly string[];
  scale: number;
  x:     number;
  y:     number;
}
