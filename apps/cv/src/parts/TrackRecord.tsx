import type { CSSProperties } from 'react';

/** the disc behind the words: one track per app, the first is the outer one */
export const TrackRecord = (props: TrackRecordProps) => {
  const trackListJSX = Array.from({ length: props.count }, (_, app) => {
    const ring = props.count - 1 - app;
    const style = {
      '--in':  `var(--ring-${ ring })`,
      '--out': `var(--ring-${ ring + 1 })`,
    } as CSSProperties;

    return (
      <i
        key = { app }
        className = 'part-record-track'
        data-on = { app === props.app }
        style = { style }
      />
    );
  });

  return (
    <div aria-hidden className = 'part-record'>
      <i className = 'part-record-body' />
      <i className = 'part-record-grooves' />
      { trackListJSX }
    </div>
  );
};

interface TrackRecordProps {
  app?:  number;
  count: number;
}
