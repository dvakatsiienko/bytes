import type { BoardView } from '../../wire/index.ts';

/** a board drawn small, to be known by: nothing in it takes a press, a key or a word from it */
export const BoardPicture = (props: BoardPictureProps) => {
  const { board, files, width } = props;

  return (
    <iframe
      // a frame that only changes its address leaves a step for Back
      key = { board.rev }
      aria-hidden
      inert
      className = 'pointer-events-none absolute top-0 left-0 block max-w-none origin-top-left border-0'
      height = { board.h }
      // a long list draws only what is near the screen
      loading = 'lazy'
      // it keeps the lock wherever its script leads it (ADR-0007)
      sandbox = 'allow-scripts'
      src = { `${ files }${ encodeURIComponent(board.file) }?rev=${ board.rev }` }
      style = {{ transform: `scale(${ width / board.w })` }}
      tabIndex = { -1 }
      title = { board.title }
      width = { board.w }
    />
  );
};

interface BoardPictureProps {
  board: BoardView;
  /** where the job's boards are served */
  files: string;
  /** how wide it is drawn, in px */
  width: number;
}
