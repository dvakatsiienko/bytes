import { getNow } from '@/lib/now';

import { content } from '@/content';

/** where he is, what he speaks, how long he works with each tool */
export const Facts = async () => {
  const now = await getNow();

  const languageListJSX = content.languages.map((language) => {
    return (
      <div key = { language.name } className = 'contents'>
        <dt className = 'inline-flex items-center gap-[calc(4*var(--pt))]'>
          <img
            alt = { flagNames[ language.flag ] ?? '' }
            className = 'h-[calc(9.354*var(--pt))] w-[calc(14.17*var(--pt))] rounded-[calc(1.417*var(--pt))] object-cover'
            height = '18'
            loading = 'lazy'
            src = { `/flags/${ language.flag }` }
            width = '27'
          />
          { language.name }
        </dt>
        <dd className = 'text-right text-quiet'>{ language.level }</dd>
      </div>
    );
  });
  const yearListJSX = now.years.map((year) => {
    return (
      <div key = { year.name } className = 'contents'>
        <dt>{ year.name }</dt>
        <dd className = 'contents'>
          <YearTicks count = { year.count } />
          <span className = 'text-right text-quiet'>{ year.count } years</span>
        </dd>
      </div>
    );
  });

  return (
    <div className = 'part-facts mt-[calc(9*var(--pt))]'>
      <dl className = { rowClass }>
        <dt>Location</dt>
        <dd className = 'text-right text-quiet'>
          { `${ content.place.country }, ${ now.place }` }
        </dd>
      </dl>
      <dl
        className = { `${ rowClass } ${ nextClass } mt-[calc(6*var(--pt))] pt-[calc(6*var(--pt))]` }>
        { languageListJSX }
      </dl>
      <dl
        className = { `${ nextClass } mt-[calc(9*var(--pt))] grid grid-cols-[auto_1fr_auto] items-center gap-x-[calc(8*var(--pt))] gap-y-[calc(2.5*var(--pt))] pt-[calc(7*var(--pt))]` }>
        { yearListJSX }
      </dl>
    </div>
  );
};

/** one tick is one year: the last and every fifth before it are longer */
const YearTicks = (props: YearTicksProps) => {
  const width = (props.count - 1) * 3.2 + 0.5;
  const path = Array.from({ length: props.count }, (_, year) => {
    const isLong = (props.count - 1 - year) % 5 === 0;

    return `M${ (0.25 + year * 3.2).toFixed(2) } ${ isLong ? 0 : 1.5 }V4.6`;
  }).join('');

  return (
    <svg
      aria-hidden
      className = 'ml-auto h-[calc(4.6*var(--pt))] stroke-year'
      fill = 'none'
      strokeWidth = '.5'
      style = {{ width: `calc(${ width } * var(--pt))` }}
      viewBox = { `0 0 ${ width } 4.6` }>
      <path d = { path } />
    </svg>
  );
};

const flagNames: Record<string, string> = {
  'flag-ua.png': 'Ukrainian flag',
  'flag-us.png': 'US flag',
};
const rowClass =
  'grid grid-cols-[1fr_auto] items-center gap-x-[calc(8*var(--pt))] gap-y-[calc(2.5*var(--pt))]';
const nextClass = 'border-t border-split';

interface YearTicksProps {
  count: number;
}
