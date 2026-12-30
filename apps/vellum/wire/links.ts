import { decisionNumberOf, isSameDecision } from './decision-id.ts';

/**
 * The path is the place: `/speak/decision/2` opens a decision, `/speak/screen/Main`
 * frames a screen, `/speak/comments` lists the comments and `/speak/comment/5` opens one, anything else is the overview.
 * `/blueprint` lists the blueprints, `/blueprint/map` is one and `/blueprint/map/b4` a part of it, so no design can be named blueprint; its comments have
 * the same two places as a design's, `/blueprint/map/comments` and `/blueprint/map/comment/5`. The page and
 * the command both write these links.
 */
export const parseRoute = (path: string): Route => {
  const [ , name = '', kind, rest = '', number = '' ] = path.split('/');
  if (name === BLUEPRINT) {
    if (!kind) return { kind: 'blueprints' };
    const blueprint = textOf(kind);
    if (rest === 'comments') return { blueprint, kind: 'blueprint comments' };
    if (rest === 'comment' && ONLY_DIGITS.test(number))
      return { blueprint, comment: Number(number), kind: 'blueprint comments' };

    return { blueprint, kind: 'blueprint', part: rest || undefined };
  }
  const design = textOf(name);
  if (kind === 'decision' && ONLY_DIGITS.test(rest))
    return { decision: `decision-${ rest }`, design, kind: 'decision' };
  if (kind === 'comment' && ONLY_DIGITS.test(rest))
    return { comment: Number(rest), design, kind: 'comment' };
  if (kind === 'comments') return { design, kind: 'comments' };
  if (kind === 'screen' && rest)
    return { screen: textOf(rest), design, kind: 'screen' };

  return { design, kind: 'overview' };
};

/** a part no link of ours would hold stays as it is, and names nothing */
const textOf = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export const designPath = (design: string) => `/${ encodeURIComponent(design) }`;

export const decisionPath = (design: string, decisionId: string) =>
  `${ designPath(design) }/decision/${ decisionNumberOf(decisionId) ?? decisionId }`;

/** what a screen is called in a link: its file, less what every screen's file ends on */
export const screenNameOf = (file: string) => file.replace(/\.dc\.html$/u, '');

export const screenPath = (design: string, screen: string) =>
  `${ designPath(design) }/screen/${ encodeURIComponent(screen) }`;

/**
 * Where comments are said: a design by its name, a blueprint as `blueprint/<name>`, which
 * no folder can be called. What is typed and not saved goes by it too.
 */
export const blueprintHome = (name: string) => `${ BLUEPRINT }/${ name }`;
export const isBlueprintHome = (home: string) =>
  blueprintIn(home) !== undefined;
/** what he said and did on an earlier drawing of that name and never sent: a home of its own, for no later one is to have it */
export const homeBefore = (home: string) => `${ home }${ BEFORE }`;
export const isHomeBefore = (home: string) => home.endsWith(BEFORE);
/** in no name of a drawing */
const BEFORE = ' (before)';
const blueprintIn = (home: string) =>
  home.startsWith(`${ BLUEPRINT }/`)
    ? home.slice(BLUEPRINT.length + 1)
    : undefined;

/** the list of comments, and one of them open on its element */
export const commentsPath = (home: string) => `${ homePath(home) }/comments`;
export const commentPath = (home: string, comment: number) =>
  `${ homePath(home) }/comment/${ comment }`;
const homePath = (home: string) => {
  const blueprint = blueprintIn(home);

  return blueprint === undefined ? designPath(home) : blueprintPath(blueprint);
};

/** the id in the design's own form; one the design has no more is as the link says it */
export const decisionIdOf = (
  route: Route,
  decisions: readonly { id: string }[],
) =>
  route.kind === 'decision'
    ? (decisions.find(({ id }) => isSameDecision(id, route.decision))?.id ??
      route.decision)
    : undefined;

const ONLY_DIGITS = /^\d+$/u;

/** the first part of a blueprint's path, and so no design's name */
export const BLUEPRINT = 'blueprint';

export type Route =
  | { blueprint: string; kind: 'blueprint'; part: string | undefined }
  /** the list of them, or one open on its part */
  | { blueprint: string; comment?: number; kind: 'blueprint comments' }
  | { kind: 'blueprints' }
  | DesignRoute;

export type DesignRoute =
  | { kind: 'decision'; decision: string; design: string }
  | { kind: 'screen'; screen: string; design: string }
  | { kind: 'comment'; comment: number; design: string }
  | { kind: 'comments'; design: string }
  | { kind: 'overview'; design: string };

/** the api of one design; `''` is the design itself */
export const designApi = (design: string, call = '') =>
  `/api/designs/${ encodeURIComponent(design) }${ call && `/${ call }` }`;

/** the api of the design or the blueprint a comment is said on */
export const homeApi = (home: string, call: string) => {
  const blueprint = blueprintIn(home);

  return blueprint === undefined
    ? designApi(home, call)
    : blueprintApi(blueprint, call);
};

/** a picture dima added to his words there: the page puts it there and shows it from there */
export const addedPicture = (home: string, name: string) =>
  homeApi(home, `pictures/${ name }`);

/** where a design's screen files are served: the screens ask for their assets beside them. The seal is the server's: no other site can make this address up */
export const screenFiles = (design: string, seal: string) =>
  `/screens/${ encodeURIComponent(design) }/${ seal }/`;

/** a file of a screen that is awake on a blueprint, under the key of that wake */
export const awakePath = (key: string, file: string) =>
  `/awake/${ key }/${ encodeURIComponent(file) }`;

/** the api of one blueprint; `''` is the blueprint itself */
export const blueprintApi = (name: string, call = '') =>
  `/api/blueprints/${ encodeURIComponent(name) }${ call && `/${ call }` }`;

export const blueprintsPath = `/${ BLUEPRINT }`;
/** a blueprint, or one part of it */
export const blueprintPath = (name: string, part?: string) =>
  `${ blueprintsPath }/${ encodeURIComponent(name) }${ part === undefined ? '' : `/${ part }` }`;

/** a blueprint with nothing over it, put where a picture of it needs it: `?picture=<x>,<y>,<scale>`, and `&open=s1,s2` */
export const picturePath = (name: string, { open, scale, x, y }: PictureView) =>
  `${ blueprintPath(name) }?picture=${ [ x, y, scale ].join() }${ open.length > 0 ? `&open=${ open.join() }` : '' }`;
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

/** the header by which a page says which drawing it means: another can have its name by the time a press arrives */
export const STORE_ID = 'vellum-store-id';
