import type { CSSProperties, PropsWithChildren, Ref } from 'react';

/** the disc behind the words: one track per app, the first is the outer one */
export const TrackRecord = (props: PropsWithChildren<TrackRecordProps>) => {
  const trackListJSX = Array.from({ length: props.count }, (_, app) => {
    const ring = props.count - 1 - app;
    const style = {
      '--in':  `var(--record-ring-${ ring })`,
      '--out': `var(--record-ring-${ ring + 1 })`,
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
    <div ref = { props.ref } aria-hidden className = 'part-record'>
      <i className = 'part-record-body' />
      <i className = 'part-record-grooves' />
      { trackListJSX }
      { props.children }
    </div>
  );
};

interface TrackRecordProps {
  app?:  number;
  count: number;
  ref?:  Ref<HTMLDivElement>;
}
