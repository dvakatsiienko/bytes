import { useKeys } from '@/keys/use-keys.ts';
import { IN_PLACE, navigate } from '@/nav';

/**
 * The arrow keys in the panel's list. ↑ ↓ move the focus from row to row and open nothing, → opens the row, ← folds it and
 * leaves the view where it is. The row that is open has the focus itself, not its link, so Enter still answers it.
 */
export const useRowKeys = (foldPath: string) => {
  useKeys('rows', {
    does: {
      fold: () => {
        if (rowNow().row?.dataset.open === undefined) return;
        focusFolded();
        navigate(foldPath, IN_PLACE);
      },
      unfold: () => {
        const { row } = rowNow();
        const link = linkOf(row);
        if (!(row && link) || row.dataset.open !== undefined) return;
        navigate(link.pathname);
        onceDrawn(() => row.focus({ preventScroll: true }));
      },
      walk: (direction) => {
        const { all, row } = rowNow();
        const next = all[ (row ? all.indexOf(row) : -1) + direction ];
        linkOf(next)?.focus();
      },
    },
    is: { isThere: true },
  });
};

/** before the row folds by a key: its link has the focus then, or its neighbour's, for a settled one may leave the list */
export const focusFolded = () => {
  const { all, row } = rowNow();
  const at = row ? all.indexOf(row) : -1;
  const beside = [ row, all[ at + 1 ], all[ at - 1 ] ];
  onceDrawn(() => linkOf(beside.find((one) => one?.isConnected))?.focus());
};

/** the row whose link or button has the focus, or else the one that is open */
const rowNow = () => {
  const all = [
    ...document.querySelectorAll<HTMLElement>('[data-list] [data-row]'),
  ];

  return {
    all,
    row:
      all.find(
        (one) =>
          one !== document.activeElement &&
          one.contains(document.activeElement),
      ) ??
      all.find(({ dataset }) => dataset.open !== undefined) ??
      all.find((one) => one === document.activeElement),
  };
};
const linkOf = (row: HTMLElement | undefined) =>
  row?.querySelector<HTMLAnchorElement>('[data-row-link]');
const onceDrawn = (then: () => void) => requestAnimationFrame(then);
