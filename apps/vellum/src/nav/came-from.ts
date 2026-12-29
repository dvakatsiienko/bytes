import { inOurNames } from '../../wire/index.ts';

/**
 * The part of a drawing he came from, for as long as this tab is in that design. It is
 * kept by its names and never as an address: a screen in the lens can write here too.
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

export const drawingBefore = (design: string): CameFrom | undefined => {
  try {
    const from = JSON.parse(
      inOurNames(sessionStorage.getItem(KEY) ?? 'null'),
    ) as Partial<CameFrom> | null;
    if (from?.design !== design) return undefined;

    return {
      blueprint: String(from.blueprint),
      comments:  Number(from.comments) || 0,
      design,
      part:      String(from.part),
    };
  } catch {
    return undefined;
  }
};

const KEY = 'came-from';

export interface CameFrom {
  blueprint: string;
  /** what was open on that part then */
  comments:  number;
  design:    string;
  part:      string;
}
