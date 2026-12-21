// the save bar's week in words: every figure the bar, its hovers and the opened week print

import type { Day, Week } from '@/api.ts';

// the five kinds the cleaner keeps out of a read, in the order the opened week lists them, each with what is said
// in its place
export const CUT_ROWS = [
  [ 'paths', 'paths', 'its last part' ],
  [ 'fileLinks', 'file links', 'its type and «file link»' ],
  [ 'longIds', 'long ids', '«an id»' ],
  [ 'gitHashes', 'git hashes', '«a commit»' ],
  [ 'pids', 'pids', '«pid»' ],
] as const satisfies readonly (readonly [keyof Week[ 'cut' ], string, string])[];

const DAY_NAMES: Record<string, string> = {
  fri: 'friday',
  mon: 'monday',
  sat: 'saturday',
  sun: 'sunday',
  thu: 'thursday',
  tue: 'tuesday',
  wed: 'wednesday',
};

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

// «3 h 18 min», «41 min»; a little heard is never «0 min»
export const minutesText = (minutes: number) => {
  if (minutes > 0 && minutes < 0.5) return 'under 1 min';
  const whole = Math.round(minutes);
  if (whole < 60) return `${ whole } min`;
  const rest = whole % 60;

  return rest ? `${ Math.floor(whole / 60) } h ${ rest } min` : `${ whole / 60 } h`;
};

export const countText = (count: number) => count.toLocaleString('en-US');

export const readsText = (count: number) =>
  count === 1 ? '1 read' : `${ countText(count) } reads`;

// «3 dec» from «2026-12-03»
const dateText = (date: string) => {
  const [ , month, day ] = date.split('-').map(Number);

  return `${ day } ${ MONTHS[ (month ?? 1) - 1 ] }`;
};

export const rangeText = (days: Day[]) =>
  `${ dateText(days[ 0 ]?.date ?? '') } to ${ dateText(days.at(-1)?.date ?? '') }`;

export const dayNameOf = (day: Day) => DAY_NAMES[ day.weekday ] ?? day.weekday;

export const percentOf = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0;

// where the cut count stands, read off the week's own read days: none counted (before the first relaunch, or a
// week run on an older build), counted the whole week, or counted from a day after uncounted reads
export const cutStateOf = (week: Week): CutState => {
  const hasReads = (day: Day) => day.reads > 0 || day.unspoken > 0;
  const first = week.days.findIndex((day) => day.counted && hasReads(day));
  if (first === -1) return { kind: 'not counted' };
  const chars = CUT_ROWS.reduce((sum, [ key ]) => sum + week.cut[ key ].chars, 0);
  const isPartial = week.days.slice(0, first).some(hasReads);
  const from = isPartial ? dateText(week.days[ first ]?.date ?? '') : undefined;

  return { chars, from, kind: 'counted' };
};

export type CutState =
  | { kind: 'not counted' }
  | { chars: number; from?: string | undefined; kind: 'counted' };
