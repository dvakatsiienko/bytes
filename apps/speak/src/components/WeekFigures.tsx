import type { ReactElement, ReactNode } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';

import type { Day, Week } from '@/api.ts';
import {
  countText,
  CUT_ROWS,
  type CutState,
  cutStateOf,
  minutesText,
  percentOf,
  readsText,
} from '@/week.ts';

// the save bar's right half: the week strip, listened, saved and cut. each grows its hover out of the bar; a click on
// the strip opens the week. a refused save takes the strip's room; under 1100 wide the «this week» label goes, under
// 1000 «not read aloud», under 800 «saved», under 600 all but
// «listened», and that one too while the bar has something to say
export const WeekFigures = (props: WeekFiguresProps) => {
  const cut = cutStateOf(props.week);

  return (
    <div className = 'ml-auto flex shrink-0 items-center gap-1.5'>
      { !props.isStripAside && (
        <BarPop
          content = { <DayRows days = { props.week.days } /> }
          isDisabled = { props.isOpen }
          trigger = {
            <button
              data-week-strip
              aria-expanded = { props.isOpen }
              aria-label = 'this week, day by day. opens the week'
              className = { `${ figClass } max-[600px]:hidden ${ props.isOpen ? 'bg-white/10' : '' }` }
              type = 'button'
              onClick = { props.onOpen }
            />
          }>
          <span className = 'max-[1100px]:hidden'>this week</span>
          <WeekStrip days = { props.week.days } />
        </BarPop>
      ) }
      <BarPop
        isDisabled = { props.isOpen }
        content = {
          <>
            <p className = { popTitleClass }>where the text came from</p>
            <AppRows week = { props.week } />
            <p className = 'mt-2 text-pill-muted'>
              { props.week.reads
                ? `${ readsText(props.week.reads) } in the last seven days`
                : 'no reads in the last seven days' }
            </p>
          </>
        }
        trigger = {
          // BarPop renders its children into this button, which names it
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label
          <button
            className = { `${ figClass } ${ props.isTold ? 'max-[600px]:hidden' : '' }` }
            data-fig = 'listened'
            type = 'button'
          />
        }>
        <b className = { figValueClass }>{ minutesText(props.week.minutes) }</b>
        listened
      </BarPop>
      <span className = { `${ figClass } max-[800px]:hidden` } data-fig = 'saved'>
        <b className = { figValueClass }>{ minutesText(props.week.savedMinutes) }</b>
        saved
      </span>
      <span
        aria-hidden = 'true'
        className = 'mx-1 h-5 w-px shrink-0 bg-pill-line max-[1000px]:hidden'
      />
      <BarPop
        align = 'end'
        isDisabled = { props.isOpen }
        content = {
          <>
            <p className = { popTitleClass }>what speak kept out of your ears</p>
            <CutRows cut = { cut } week = { props.week } />
          </>
        }
        trigger = {
          // BarPop renders its children into this button, which names it
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label
          <button
            className = { `${ figClass } max-[1000px]:hidden` }
            data-fig = 'cut'
            type = 'button'
          />
        }>
        { cut.kind === 'counted' ? (
          <>
            <b className = { figValueClass }>{ countText(cut.chars) }</b>
            not read aloud
          </>
        ) : (
          <>
            not read aloud
            <b className = 'font-normal text-pill-ink'>not counted yet</b>
          </>
        ) }
      </BarPop>
    </div>
  );
};

// seven days of twelve bars, each two hours of that day's minutes heard; today's bars take the accent, an empty
// day stays a flat line
const WeekStrip = (props: { days: Day[] }) => {
  const tallest = Math.max(...props.days.flatMap((day) => day.bars), 0);
  const barListJSX = props.days.flatMap((day, index) => {
    return day.bars.map((minutes, bar) => {
      const height = tallest ? Math.max(2, (minutes / tallest) * 26) : 2;

      return (
        <rect
          key = { `${ day.date }-${ bar }` }
          className = { day.isToday ? 'fill-pill-accent' : 'fill-pill-week' }
          height = { height }
          rx = '1'
          width = '2'
          x = { index * 38 + bar * 3 }
          y = { (28 - height) / 2 }
        />
      );
    });
  });

  return (
    <svg
      aria-hidden = 'true'
      className = 'block h-7 w-[263px] shrink-0 max-[1200px]:w-[150px]'
      preserveAspectRatio = 'none'
      viewBox = '0 0 263 28'>
      { barListJSX }
    </svg>
  );
};

// a day a row: its minutes as a bar, then minutes and reads; an empty day reads «no reads», unspoken reads stand
// apart in the muted ink
const DayRows = (props: { days: Day[] }) => {
  const longest = Math.max(...props.days.map((day) => day.minutes), 0);
  const hasUnspoken = props.days.some((day) => day.unspoken > 0);
  const rowListJSX = props.days.map((day) => {
    return (
      <div
        key = { day.date }
        className = { `col-span-full grid grid-cols-subgrid items-center ${ day.isToday ? 'text-pill-accent' : '' }` }
        data-day = { day.date }>
        <span className = { day.isToday ? 'font-semibold' : '' }>
          { day.weekday }
        </span>
        <Track
          className = { day.isToday ? 'bg-pill-accent' : 'bg-pill-week' }
          share = { longest ? day.minutes / longest : 0 }
        />
        <span className = 'text-right'>
          { day.reads ? minutesText(day.minutes) : '' }
        </span>
        <span className = 'text-right text-pill-muted'>
          { day.reads ? readsText(day.reads) : 'no reads' }
        </span>
        { hasUnspoken && (
          <span data-unspoken className = 'text-right text-pill-muted'>
            { day.unspoken ? `${ day.unspoken } unspoken` : '' }
          </span>
        ) }
      </div>
    );
  });

  return (
    <>
      <p className = { popTitleClass }>this week, day by day</p>
      <div
        className = { `grid ${ hasUnspoken ? 'grid-cols-[max-content_minmax(96px,1fr)_max-content_max-content_max-content]' : 'grid-cols-[max-content_minmax(120px,1fr)_max-content_max-content]' } gap-x-2.5 gap-y-0 [&>*]:h-[26px]` }>
        { rowListJSX }
      </div>
      <p className = 'mt-2 text-pill-muted'>a click opens the week</p>
    </>
  );
};

// the top four apps by reads and «other», each with its reads and its share of the week
export const AppRows = (props: { week: Week }) => {
  const most = Math.max(...props.week.apps.map((app) => app.reads), 0);
  const rowListJSX = props.week.apps.map((app) => {
    return (
      <div
        key = { app.name }
        className = 'col-span-full grid h-[26px] grid-cols-subgrid items-center'>
        <span className = 'max-w-36 truncate' title = { app.name }>
          { app.name }
        </span>
        <Track className = 'bg-meter' share = { most ? app.reads / most : 0 } />
        <span className = 'text-right text-pill-muted'>
          { readsText(app.reads) }
        </span>
        <span className = 'text-right'>
          { percentOf(app.reads, props.week.reads) }%
        </span>
      </div>
    );
  });

  return (
    <div className = 'grid grid-cols-[max-content_minmax(96px,1fr)_max-content_max-content] gap-x-2.5'>
      { rowListJSX }
    </div>
  );
};

// the cut by kind, the most cut first: kinds, counts and what each is said as, never a cut text
const CutRows = (props: { cut: CutState; week: Week }) => {
  if (props.cut.kind === 'not counted') return <NotCounted />;
  const rows = CUT_ROWS.toSorted(
    (a, b) => props.week.cut[ b[ 0 ] ].times - props.week.cut[ a[ 0 ] ].times,
  );
  const rowListJSX = rows.map(([ key, kind, saidAs ]) => {
    return (
      <tr key = { key }>
        <td className = 'py-1 pr-2.5 text-right font-semibold'>
          { countText(props.week.cut[ key ].times) }
        </td>
        <td className = 'py-1 pr-4'>{ kind }</td>
        <td className = 'py-1'>{ saidAs }</td>
      </tr>
    );
  });

  return (
    <>
      <table className = 'border-collapse'>
        <thead>
          <tr className = 'text-left text-pill-muted'>
            <th className = 'pr-2.5 pb-1 text-right font-normal'>times</th>
            <th className = 'pr-4 pb-1 font-normal'>kind</th>
            <th className = 'pb-1 font-normal'>said as</th>
          </tr>
        </thead>
        <tbody>{ rowListJSX }</tbody>
      </table>
      { props.cut.from && (
        <p className = 'mt-2 text-pill-muted'>counted from { props.cut.from }</p>
      ) }
    </>
  );
};

export const NotCounted = () => {
  return (
    <p className = 'flex flex-col'>
      <span>not counted yet</span>
      <span className = 'text-pill-muted'>
        counting starts at the next relaunch
      </span>
    </p>
  );
};

// a share of the widest row, as a rounded bar
const Track = (props: TrackProps) => {
  return (
    <span className = 'block'>
      <i
        className = { `block h-2 rounded-full ${ props.className }` }
        style = {{ width: `${ Math.round(props.share * 100) }%` }}
      />
    </span>
  );
};

// a hover that grows out of the save bar: flush on its top edge, the bar's own glass, inward corners where they meet.
// it opens on hover and on keyboard focus and closes on escape; the trigger keeps its own click
const BarPop = (props: BarPopProps) => {
  return (
    <Tooltip disabled = { props.isDisabled }>
      <TooltipTrigger closeOnClick = { false } delay = { 0 } render = { props.trigger }>
        { props.children }
      </TooltipTrigger>
      <TooltipContent
        align = { props.align ?? 'center' }
        // an end-aligned hover steps in off the bar's rounded end, so its inward corner lands on the bar's flat top
        alignOffset = { props.align === 'end' ? 32 : 0 }
        className = { popClass }
        // the trigger sits 10 px under the bar's outer edge; 9 lays the hover over the bar's 1 px top border, so the
        // two read as one shape
        sideOffset = { 9 }>
        { props.content }
      </TooltipContent>
    </Tooltip>
  );
};

const figClass =
  'flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-2.5 text-sm text-pill-muted hover:bg-white/10 data-popup-open:bg-white/10';

const figValueClass = 'font-semibold text-pill-ink';

const popTitleClass = 'mb-2 font-semibold';

// the kit tooltip's arrow is the popup's last child: a hover that grows out of the bar has none. each inward corner
// is 17 px square over the hover's own side border, and draws that border's 1 px line round its curve into the bar's
// top border, so the edge runs as one line
const popClass =
  'relative block w-auto max-w-none min-w-[340px] rounded-[16px] rounded-b-none border border-b-0 border-pill-line bg-pill px-4 pt-3.5 pb-3 text-left text-sm text-pill-ink shadow-[0_-10px_28px_rgb(0_0_0/0.2)] [&>:last-child]:hidden before:pointer-events-none before:absolute before:bottom-0 before:-left-[17px] before:size-[17px] before:bg-[radial-gradient(circle_at_0_0,transparent_16px,var(--color-pill-line)_16.5px,var(--color-pill-line)_17px,transparent_17.5px),radial-gradient(circle_at_0_0,transparent_16px,var(--color-pill)_16.5px)] after:pointer-events-none after:absolute after:-right-[17px] after:bottom-0 after:size-[17px] after:bg-[radial-gradient(circle_at_100%_0,transparent_16px,var(--color-pill-line)_16.5px,var(--color-pill-line)_17px,transparent_17.5px),radial-gradient(circle_at_100%_0,transparent_16px,var(--color-pill)_16.5px)]';

interface WeekFiguresProps {
  isOpen:       boolean;
  // a refused save's message needs the room
  isStripAside: boolean;
  // an unsaved edit or a refusal: on a phone it takes the figure's room too
  isTold:       boolean;
  onOpen:       () => void;
  week:         Week;
}

interface BarPopProps {
  align?:      'center' | 'end';
  children:    ReactNode;
  content:     ReactNode;
  isDisabled?: boolean;
  trigger:     ReactElement;
}

interface TrackProps {
  className: string;
  share:     number;
}
