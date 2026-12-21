import { ScrollArea } from '@ui/kit/components/scroll-area';
import { cn } from 'cn';

import type { Piece } from '../../art/pieces.ts';
import { groups, pieces } from '../../art/pieces.ts';
import { navigate, opensInPlace, pathOf } from '../route.ts';

/** every piece, grouped by where it ships: the profile, frame, bytes, then spots and icons */
export const PiecesList = (props: PiecesListProps) => {
  const groupListJSX = groups.map((group) => {
    const itemListJSX = pieces
      .filter((piece) => piece.group === group)
      .map((piece) => {
        const isActive = piece.id === props.piece.id;
        const route = { piece: piece.id, view: { kind: 'live' } } as const;

        return (
          <li key = { piece.id }>
            <a
              aria-current = { isActive ? 'page' : undefined }
              href = { pathOf(route) }
              className = { cn(
                'flex items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-ink-muted transition-colors duration-150 hover:bg-fill-on/60 hover:text-ink',
                isActive && 'bg-fill-on font-semibold text-ink',
              ) }
              onClick = { (event) => {
                if (!opensInPlace(event)) return;
                event.preventDefault();
                navigate(route);
                props.onPick?.();
              } }>
              <span className = 'truncate'>{ piece.id }</span>
              <span className = 'text-sm text-ink-muted'>{ piece.kind }</span>
            </a>
          </li>
        );
      });

    return (
      <section
        key = { group }
        aria-labelledby = { `group-${ group }` }
        className = 'px-2 pb-3'>
        <h3 className = 'px-2 pb-1 text-sm text-ink-muted' id = { `group-${ group }` }>
          { group }
        </h3>
        <ul>{ itemListJSX }</ul>
      </section>
    );
  });

  return (
    <nav
      aria-labelledby = 'pieces-title'
      className = 'flex max-h-[inherit] min-h-0 flex-1 flex-col'>
      <h2
        className = 'flex items-baseline justify-between px-4 pt-3 pb-1 text-sm font-semibold text-ink'
        id = 'pieces-title'>
        pieces
        <span className = 'font-mono tracking-normal normal-case'>
          { pieces.length }
        </span>
      </h2>
      <ScrollArea className = 'min-h-0 flex-1'>
        <div className = 'pt-1'>{ groupListJSX }</div>
      </ScrollArea>
    </nav>
  );
};

interface PiecesListProps {
  onPick?: () => void;
  piece:   Piece;
}
