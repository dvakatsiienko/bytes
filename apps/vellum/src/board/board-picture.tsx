import type { BoardView } from '../../wire/index.ts';
import { boardFiles } from '../../wire/index.ts';

/** a board drawn small, to be known by: nothing in it takes a press, a key or a word from it */
export const BoardPicture = (props: BoardPictureProps) => {
  const { board, job, width } = props;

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
      sandbox = 'allow-scripts allow-same-origin'
      src = { `${ boardFiles(job) }${ encodeURIComponent(board.file) }?rev=${ board.rev }` }
      style = {{ transform: `scale(${ width / board.w })` }}
      tabIndex = { -1 }
      title = { board.title }
      width = { board.w }
    />
  );
};

interface BoardPictureProps {
  board: BoardView;
  job:   string;
  /** how wide it is drawn, in px */
  width: number;
}
