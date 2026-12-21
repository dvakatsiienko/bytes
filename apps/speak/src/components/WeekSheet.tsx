import { ChevronDown } from 'lucide-react';

import { pillButtonClass } from '@/components/Header.tsx';
import { AppRows, NotCounted } from '@/components/WeekFigures.tsx';

import type { Day, Week } from '@/api.ts';
import {
  countText,
  CUT_ROWS,
  cutStateOf,
  dayNameOf,
  minutesText,
  rangeText,
  readsText,
} from '@/week.ts';

// the week, opened: the save bar grown upward over the page, so nothing under it moves. a day's block shows while the
// pointer is on its column or the keyboard is on its day, none at rest
export const WeekSheet = (props: WeekSheetProps) => {
  const cut = cutStateOf(props.week);
  const tallest = Math.max(
    ...props.week.days.flatMap((day) => day.readMinutes),
    0,
  );

  const dayListJSX = props.week.days.map((day, index) => {
    const blockId = `day-block-${ day.date }`;

    return (
      <div
        key = { day.date }
        data-day-column
        className = 'group/day relative min-w-0'>
        <button
          aria-describedby = { blockId }
          aria-label = { `${ dayNameOf(day) }: ${ dayLineOf(day) }` }
          className = 'block w-full cursor-default rounded-lg text-left'
          data-day = { day.date }
          type = 'button'>
          <span
            className = { `flex h-[84px] items-center rounded-lg px-1 ${ dayOnClass }` }>
            <DayBars day = { day } tallest = { tallest } />
          </span>
          <span className = 'mt-1.5 flex gap-2 pl-1 text-sm text-pill-muted'>
            <span
              className = {
                day.isToday ? 'font-semibold text-pill-accent' : 'text-pill-ink'
              }>
              { day.weekday }
            </span>
            { day.reads ? minutesText(day.minutes) : 'no reads' }
          </span>
          { day.unspoken > 0 && (
            <span data-unspoken className = 'block pl-1 text-sm text-pill-muted'>
              { day.unspoken } unspoken
            </span>
          ) }
        </button>
        <DayBlock day = { day } id = { blockId } side = { index < 3 ? 'right' : 'left' } />
      </div>
    );
  });

  const cutRowListJSX = CUT_ROWS.map(([ key, kind, saidAs ]) => {
    return (
      <div key = { key } className = { cutRowClass }>
        <span>{ kind }</span>
        <span className = 'text-right'>
          { countText(props.week.cut[ key ].times) }
        </span>
        <span className = 'text-right'>
          { countText(props.week.cut[ key ].chars) }
        </span>
        <span className = 'text-pill-muted'>{ saidAs }</span>
      </div>
    );
  });

  return (
    <section
      data-week-sheet
      aria-label = 'this week'
      className = 'absolute inset-x-[-1px] bottom-full flex flex-col gap-4 rounded-t-[28px] border border-b-0 border-pill-line bg-pill px-6 pt-5 pb-[18px] text-pill-ink'>
      <div className = 'flex items-baseline gap-4'>
        <p className = 'min-w-0 flex-1 text-[22px] leading-[1.35] tracking-[-0.02em] select-text'>
          { props.week.reads ? (
            <>
              this week you heard{ ' ' }
              <b className = 'font-bold'>{ minutesText(props.week.minutes) }</b>.
              that is{ ' ' }
              <b className = 'font-bold'>
                { minutesText(props.week.savedMinutes) }
              </b>{ ' ' }
              of reading you did not do.
            </>
          ) : (
            'nothing was read aloud this week.'
          ) }
        </p>
        <span className = 'text-sm whitespace-nowrap text-pill-muted'>
          { rangeText(props.week.days) }, { readsText(props.week.reads) }
        </span>
        <button
          className = { `${ pillButtonClass } flex shrink-0 items-center gap-1.5` }
          type = 'button'
          onClick = { props.onFold }>
          <ChevronDown aria-hidden = 'true' className = 'size-3.5' />
          fold
        </button>
      </div>
      <div data-days className = 'grid grid-cols-7 gap-3.5'>
        { dayListJSX }
      </div>
      <div className = 'grid grid-cols-2 gap-12 border-t border-white/10 pt-3.5 text-sm'>
        <div>
          <p className = 'mb-1.5 font-semibold'>where the text came from</p>
          { props.week.reads ? (
            <AppRows week = { props.week } />
          ) : (
            <p className = 'text-pill-muted'>no reads in the last seven days</p>
          ) }
        </div>
        <div>
          <p className = 'mb-1.5 font-semibold'>
            not read aloud{ ' ' }
            { cut.kind === 'counted' && cut.from
              ? `since ${ cut.from }`
              : 'in the last seven days' }
          </p>
          { cut.kind === 'counted' ? (
            <>
              <div className = { `${ cutRowClass } h-6 text-pill-muted` }>
                <span>kind</span>
                <span className = 'text-right'>times</span>
                <span className = 'text-right'>characters</span>
                <span>said as</span>
              </div>
              { cutRowListJSX }
            </>
          ) : (
            <NotCounted />
          ) }
        </div>
      </div>
    </section>
  );
};

// one bar a read, as tall as the minutes heard, mirrored on the middle; today's in the accent, an empty day a flat
// line
const DayBars = (props: { day: Day; tallest: number }) => {
  const barListJSX = props.day.readMinutes.map((minutes, bar) => {
    const share = props.tallest ? minutes / props.tallest : 0;

    return (
      <i
        key = { bar }
        className = { `block w-0.5 min-w-px shrink rounded-full ${ props.day.isToday ? 'bg-pill-accent' : 'bg-pill-week' }` }
        style = {{ height: `max(2px, ${ Math.round(share * 90) }%)` }}
      />
    );
  });
  if (props.day.readMinutes.length === 0)
    return (
      <span
        aria-hidden = 'true'
        className = 'block h-0.5 w-full rounded-full bg-pill-line'
      />
    );

  return (
    <span
      aria-hidden = 'true'
      className = { `flex h-full w-full items-center gap-px overflow-hidden ${ props.day.readMinutes.length > 1 ? 'justify-between' : 'justify-center' }` }>
      { barListJSX }
    </span>
  );
};

// a day in numbers, laid beside its column while it is on; it lets the pointer through to the day under it
const DayBlock = (props: { day: Day; id: string; side: 'left' | 'right' }) => {
  const { day } = props;
  const engines = day.block.engines
    .map((engine) => `${ engine.name } ${ engine.reads }`)
    .join(', ');

  return (
    <div
      data-day-block
      className = { `pointer-events-none absolute top-0 z-10 hidden w-[268px] flex-col gap-1 rounded-xl border border-white/16 bg-[color-mix(in_srgb,var(--color-pill)_86%,white)] px-3.5 py-2.5 text-sm leading-[21px] shadow-[0_12px_32px_rgb(0_0_0/0.4)] group-hover/day:flex [[data-days]:not(:has([data-day-column]:hover))_[data-day-column]:has(:focus-visible)_&]:flex ${ props.side === 'right' ? 'left-[calc(100%+8px)]' : 'right-[calc(100%+8px)]' }` }
      id = { props.id }>
      <p className = 'flex justify-between'>
        <b className = 'text-[15px]'>{ dayNameOf(day) }</b>
        <span>
          { day.reads ? `${ minutesText(day.minutes) } heard` : 'no reads' }
        </span>
      </p>
      { day.reads > 0 && (
        <>
          <Fact name = 'reads' value = { countText(day.reads) } />
          <Fact
            name = 'reading saved'
            value = { minutesText(day.block.savedMinutes) }
          />
          { day.block.longest && (
            <Fact
              name = 'longest read'
              value = { `${ minutesText(day.block.longest.minutes) }, ${ day.block.longest.app }` }
            />
          ) }
          <Fact name = 'engines' value = { engines } />
        </>
      ) }
      { day.unspoken > 0 && (
        <Fact name = 'unspoken' value = { countText(day.unspoken) } />
      ) }
    </div>
  );
};

const Fact = (props: { name: string; value: string }) => {
  return (
    <p className = 'flex justify-between gap-3 text-pill-muted'>
      { props.name }
      <span className = 'truncate text-pill-ink'>{ props.value }</span>
    </p>
  );
};

// a day is on while the pointer is on its column, or the keyboard on its day while the pointer is on no day: one
// day on at a time
const dayOnClass =
  'group-hover/day:bg-pill-accent/12 [[data-days]:not(:has([data-day-column]:hover))_[data-day-column]:has(:focus-visible)_&]:bg-pill-accent/12';

const cutRowClass =
  'grid h-[26px] grid-cols-[86px_44px_80px_minmax(0,1fr)] items-center gap-3.5';

const dayLineOf = (day: Day) =>
  day.reads
    ? `${ minutesText(day.minutes) }, ${ readsText(day.reads) }`
    : 'no reads';

interface WeekSheetProps {
  onFold: () => void;
  week:   Week;
}
