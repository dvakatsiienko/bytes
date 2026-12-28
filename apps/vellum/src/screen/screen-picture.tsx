import type { ScreenView } from '../../wire/index.ts';

/** a screen drawn small, to be known by: nothing in it takes a press, a key or a word from it */
export const ScreenPicture = (props: ScreenPictureProps) => {
  const { screen, files, width } = props;

  return (
    <iframe
      // a frame that only changes its address leaves a step for Back
      key = { screen.rev }
      aria-hidden
      inert
      className = 'pointer-events-none absolute top-0 left-0 block max-w-none origin-top-left border-0'
      height = { screen.h }
      // a long list draws only what is near the screen
      loading = 'lazy'
      // it keeps the lock wherever its script leads it (ADR-0007)
      sandbox = 'allow-scripts'
      src = { `${ files }${ encodeURIComponent(screen.file) }?rev=${ screen.rev }` }
      style = {{ transform: `scale(${ width / screen.w })` }}
      tabIndex = { -1 }
      title = { screen.title }
      width = { screen.w }
    />
  );
};

interface ScreenPictureProps {
  screen: ScreenView;
  /** where the design's screens are served */
  files:  string;
  /** how wide it is drawn, in px */
  width:  number;
}
