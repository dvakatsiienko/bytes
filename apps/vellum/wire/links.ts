/**
 * The path is the place: `/speak/ask/2` opens an ask, `/speak/board/Main`
 * frames a board, anything else is the overview. The page and
 * the command both write these links.
 */
export const parseRoute = (path: string): Route => {
  const [ , name = '', kind, rest = '' ] = path.split('/');
  const job = textOf(name);
  if (kind === 'ask' && ASK_NUMBER.test(rest))
    return { ask: `ask-${ rest }`, job, kind: 'ask' };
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

export const askIdOf = (route: Route) =>
  route.kind === 'ask' ? route.ask : undefined;

const ASK_NUMBER = /^\d+$/u;
const ASK_PREFIX = /^ask-/u;

export type Route =
  | { kind: 'ask'; ask: string; job: string }
  | { kind: 'board'; board: string; job: string }
  | { kind: 'overview'; job: string };

/** the api of one job; `''` is the job itself */
export const jobApi = (job: string, call = '') =>
  `/api/jobs/${ encodeURIComponent(job) }${ call && `/${ call }` }`;

/** where a job's board files are served: the boards ask for their assets beside them */
export const boardFiles = (job: string) =>
  `/boards/${ encodeURIComponent(job) }/`;
