/**
 * The path is the place: `/speak/ask/2` opens an ask, `/speak/board/Main`
 * frames a board, anything else is the overview. The page and
 * the command both write these links.
 */
export const parseRoute = (path: string): Route => {
  const [ , job = '', kind, rest = '' ] = path.split('/');
  if (kind === 'ask' && ASK_NUMBER.test(rest))
    return { ask: `ask-${ rest }`, job, kind: 'ask' };
  if (kind === 'board' && rest)
    return { board: decodeURIComponent(rest), job, kind: 'board' };

  return { job, kind: 'overview' };
};

export const askPath = (job: string, askId: string) =>
  `/${ job }/ask/${ askId.replace(ASK_PREFIX, '') }`;

export const boardPath = (job: string, board: string) =>
  `/${ job }/board/${ encodeURIComponent(board) }`;

export const askIdOf = (route: Route) =>
  route.kind === 'ask' ? route.ask : undefined;

const ASK_NUMBER = /^\d+$/u;
const ASK_PREFIX = /^ask-/u;

export type Route =
  | { kind: 'ask'; ask: string; job: string }
  | { kind: 'board'; board: string; job: string }
  | { kind: 'overview'; job: string };
