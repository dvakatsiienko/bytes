import { inOurNames } from '../../wire/index.ts';

/**
 * The part of a drawing he came from, for as long as this tab is in that job. It is
 * kept by its names and never as an address: a board in the loupe can write here too.
 */
export const rememberDrawing = (from: CameFrom) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(from));
  } catch {
    // full or blocked: the way back is the browser's own
  }
};

export const forgetDrawing = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // blocked, so it holds none
  }
};

export const drawingBefore = (job: string): CameFrom | undefined => {
  try {
    const from = JSON.parse(
      inOurNames(sessionStorage.getItem(KEY) ?? 'null'),
    ) as Partial<CameFrom> | null;
    if (from?.job !== job) return undefined;

    return {
      canvas:   String(from.canvas),
      comments: Number(from.comments) || 0,
      job,
      part:     String(from.part),
    };
  } catch {
    return undefined;
  }
};

const KEY = 'came-from';

export interface CameFrom {
  canvas:   string;
  /** what was open on that part then */
  comments: number;
  job:      string;
  part:     string;
}
