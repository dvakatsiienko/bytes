'use client';

import { useState } from 'react';

import type { Content, Kind } from '../../script/content-schema';
import { NextIcon, PreviousIcon } from './icons';
import { TrackRecord } from './TrackRecord';

/** dima's four apps on one tuning scale */
export const Display = (props: DisplayProps) => {
  const [ index, setIndex ] = useState(0);
  const count = props.apps.length;
  const app = props.apps[ index ];
  if (!app) return null;

  const rulerJSX = props.apps.map((one, at) => {
    return (
      <button
        key = { one.name }
        aria-current = { at === index }
        type = 'button'
        onClick = { () => setIndex(at) }>
        { one.name }
      </button>
    );
  });
  // the words of all four stand in the page as it is served; the closed ones are hidden
  const wordListJSX = props.apps.map((one, at) => {
    const stackJSX = one.stack.map((tool) => {
      return (
        <li
          key = { tool }
          className = 'inline-flex items-center gap-[8px] column:gap-[6px]'>
          <i
            className = 'h-[11px] w-[3px] rounded-[1.5px]'
            style = {{ background: glassLight(props.kinds[ tool ]) }}
          />
          { tool }
        </li>
      );
    });

    return (
      <div key = { one.name } hidden = { at !== index }>
        <p className = 'text-[14px] leading-none font-semibold text-glass-quiet'>
          { one.kind }
        </p>
        <h2 className = 'mt-[12px] -ml-[5px] text-[88px] leading-none font-bold tracking-[-.03em] whitespace-nowrap tight:mt-[10px] tight:text-[78px] narrow:-ml-[3px] narrow:text-[min(7cqi,calc(9.2cqi-25.5px))] column:-ml-[2px] column:text-[min(12.4cqi,calc(15cqi-11.5px))] tablet:-ml-[4px] tablet:text-[min(80px,calc(14.5cqi-17px))]'>
          { one.name }
        </h2>
        <p className = 'mt-[17px] text-[16px] leading-[1.4] whitespace-nowrap text-glass-line tight:mt-[13px] narrow:min-h-[2.8em] narrow:whitespace-normal column:min-h-[2.8em] column:whitespace-normal'>
          { one.line }
        </p>
        <ul className = 'mt-[20px] flex flex-wrap gap-[20px] text-[14px] leading-none font-semibold text-glass-tool tight:mt-[16px] column:gap-x-[12px] column:gap-y-[10px] column:text-[13px] phone-small:gap-x-[9px] tablet:gap-[20px]'>
          { stackJSX }
        </ul>
      </div>
    );
  });

  return (
    <section
      aria-label = 'Apps'
      className = 'flex flex-col pb-[40px] tight:pb-[30px] column:mt-[38px] column:pb-[34px]'>
      <div className = 'part-display mb-[20px] min-h-0 flex-1 tight:mb-[18px] column:mb-[20px] column:h-[304px] column:flex-none tablet:h-[340px]'>
        <div className = 'part-glass' data-app = { index }>
          <TrackRecord app = { index } count = { count } />
          <div className = 'part-ruler'>
            { rulerJSX }
            <i aria-hidden className = 'part-needle' />
          </div>
          <div
            aria-atomic
            aria-live = 'polite'
            className = 'mt-auto column:mt-[34px] tablet:mt-auto tablet:mb-[24px]'>
            { wordListJSX }
          </div>
        </div>
      </div>
      <div className = 'flex items-center gap-[10px]'>
        <button
          aria-keyshortcuts = 'ArrowLeft'
          aria-label = 'Previous app'
          className = 'part-key w-[52px] px-0! noscript:hidden'
          type = 'button'
          onClick = { () => setIndex((index + count - 1) % count) }>
          <PreviousIcon />
        </button>
        <button
          aria-keyshortcuts = 'ArrowRight'
          aria-label = 'Next app'
          className = 'part-key w-[52px] px-0! noscript:hidden'
          type = 'button'
          onClick = { () => setIndex((index + 1) % count) }>
          <NextIcon />
        </button>
        <span className = 'flex-1' />
        { app.url ? (
          <a
            aria-label = { `Open ${ app.name }` }
            className = 'part-key'
            data-look = 'open'
            href = { app.url }>
            Open
          </a>
        ) : (
          <span className = 'part-slot'>Private</span>
        ) }
      </div>
    </section>
  );
};

/** three lights are enough on the glass: a language, a thing that draws, the rest */
const glassLight = (kind: Kind | undefined) => {
  if (kind === 'language') return 'var(--glass-language)';
  if (kind === 'ui' || kind === 'framework') return 'var(--glass-ui)';

  return 'var(--glass-other)';
};

interface DisplayProps {
  apps:  Content[ 'apps' ];
  kinds: Content[ 'kinds' ];
}
