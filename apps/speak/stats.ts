// the week the save bar shows, summed from the read records (`~/.local/share/x-speak/reads.jsonl`) when they or the
// local day changed (admin.ts keeps the last one): no word of a read is in the file or in the answer

// a silent reader's words a minute (FTR: reading time saved)
const WORDS_A_MINUTE = 238;

const CUT_KINDS = [
  'paths',
  'fileLinks',
  'longIds',
  'gitHashes',
  'pids',
] as const;

const ENGINE_NAMES: Record<string, string> = { system: 'macOS' };
const NAMED_APPS = 4;
const DAY_MS = 86_400_000;
// one formatter a zone: making one costs more than all a line's other sums
const FORMATS = new Map<string, Intl.DateTimeFormat>();

// one line of the file, or null for one that does not parse as a record
const parseRecord = (line: string): ReadLine | null => {
  try {
    const record = JSON.parse(line);
    const isRecord =
      typeof record?.time === 'string' &&
      (record.app === null || typeof record.app === 'string') &&
      !Number.isNaN(Date.parse(record.time)) &&
      typeof record.wordsHeard === 'number' &&
      typeof record.secondsHeard === 'number' &&
      Array.isArray(record.engines) &&
      [ record.charsCut, record.timesCut ].every(isCountsOrNone);

    return isRecord ? record : null;
  } catch {
    return null;
  }
};

// a cut's counts by kind, numbers only; none on a line from before the count
const isCountsOrNone = (counts: unknown) =>
  counts === undefined ||
  (typeof counts === 'object' &&
    counts !== null &&
    Object.values(counts).every((value) => typeof value === 'number'));

// a read counts once it spoke a word
const isRead = (line: ReadLine) => line.wordsHeard > 0;
const isCounted = (line: ReadLine) =>
  typeof line.timesCut === 'object' && line.timesCut !== null;

// the local date and hour of an instant in the zone
const localOf = (instant: number, zone: string) => {
  const format =
    FORMATS.get(zone) ??
    FORMATS.set(
      zone,
      new Intl.DateTimeFormat('en-CA', {
        day:       '2-digit',
        hour:      '2-digit',
        hourCycle: 'h23',
        month:     '2-digit',
        timeZone:  zone,
        weekday:   'short',
        year:      'numeric',
      }),
    ).get(zone);
  const parts = Object.fromEntries(
    (format as Intl.DateTimeFormat)
      .formatToParts(instant)
      .map((part) => [ part.type, part.value ]),
  );

  return {
    date:    `${ parts.year }-${ parts.month }-${ parts.day }`,
    hour:    Number(parts.hour),
    weekday: String(parts.weekday).toLowerCase(),
  };
};

// the last seven local days, today last: each date steps back a whole day from today's noon in utc, so a summer-time
// change never skips or doubles one
const lastSevenDays = (now: number, zone: string) => {
  const today = localOf(now, zone).date;
  const noon = Date.parse(`${ today }T12:00:00Z`);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(noon - (6 - index) * DAY_MS)
      .toISOString()
      .slice(0, 10);

    return { date, isToday: date === today };
  });
};

const minutesOf = (lines: ReadLine[]) =>
  lines.reduce((sum, line) => sum + line.secondsHeard, 0) / 60;
const savedOf = (lines: ReadLine[]) =>
  lines.reduce((sum, line) => sum + line.wordsHeard, 0) / WORDS_A_MINUTE;

const countBy = <T>(items: T[], keyOf: (item: T) => string) =>
  items.reduce(
    (counts, item) =>
      counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1),
    new Map<string, number>(),
  );

const cutOf = (lines: ReadLine[]) =>
  Object.fromEntries(
    CUT_KINDS.map((kind) => [
      kind,
      {
        chars: lines.reduce(
          (sum, line) => sum + (line.charsCut?.[ kind ] ?? 0),
          0,
        ),
        times: lines.reduce(
          (sum, line) => sum + (line.timesCut?.[ kind ] ?? 0),
          0,
        ),
      },
    ]),
  ) as Cut;

// the week as numbers only. `nameOf` gives an app's name from its bundle id, asked once an id
export const weekOf = async (
  file: string,
  { nameOf, now, zone }: WeekOptions,
): Promise<Week> => {
  const parsed = file
    .split('\n')
    .filter((line) => line.trim())
    .map(parseRecord);
  const lines = parsed.filter((line) => line !== null);
  const days = lastSevenDays(now, zone);
  // the file grows by hundreds of lines a day: only the last eight days are placed in the zone
  const placed = lines
    .filter((line) => Date.parse(line.time) > now - 8 * DAY_MS)
    .map((line) => ({ line, local: localOf(Date.parse(line.time), zone) }));
  const [ counted ] = lines
    .filter(isCounted)
    .map((line) => Date.parse(line.time))
    .sort((a, b) => a - b);
  const firstCounted =
    counted === undefined ? null : localOf(counted, zone).date;

  const apps = [ ...new Set(placed.map(({ line }) => line.app)) ].filter(
    (app) => app !== null,
  );
  const names = new Map(
    await Promise.all(
      apps.map(async (app) => [ app, await nameOf(app) ] as const),
    ),
  );
  const appOf = (line: ReadLine) =>
    line.app ? (names.get(line.app) ?? line.app) : null;

  const week = days.map(({ date, isToday }): Day => {
    const all = placed.filter(({ local }) => local.date === date);
    const reads = all.map(({ line }) => line).filter(isRead);
    const [ longest ] = reads.toSorted((a, b) => b.secondsHeard - a.secondsHeard);
    const engines = countBy(
      reads.flatMap((line) => line.engines),
      (engine) => ENGINE_NAMES[ engine ] ?? engine,
    );

    return {
      bars: Array.from({ length: 12 }, (_, bar) =>
        minutesOf(
          all
            .filter(({ local }) => Math.floor(local.hour / 2) === bar)
            .map(({ line }) => line),
        ),
      ),
      block: {
        engines: [ ...engines ].map(([ name, count ]) => ({ name, reads: count })),
        longest: longest
          ? {
              app:     appOf(longest) ?? 'other',
              minutes: longest.secondsHeard / 60,
            }
          : null,
        reads:        reads.length,
        savedMinutes: savedOf(reads),
      },
      // a day mixing lines with and without the cut counts the ones that have it; an empty day after the first
      // counted one is counted too
      counted: all.some(({ line }) => isCounted(line))
        ? true
        : all.length === 0 && firstCounted !== null && date >= firstCounted,
      date,
      isToday,
      minutes:     minutesOf(all.map(({ line }) => line)),
      readMinutes: reads.map((line) => line.secondsHeard / 60),
      reads:       reads.length,
      unspoken:    all.filter(({ line }) => line.outcome === 'unspoken').length,
      weekday:     localOf(Date.parse(`${ date }T12:00:00Z`), 'UTC').weekday,
    };
  });

  const inWeek = placed
    .filter(({ local }) => days.some(({ date }) => date === local.date))
    .map(({ line }) => line);
  const weekReads = inWeek.filter(isRead);
  const ranked = [ ...countBy(weekReads, (line) => appOf(line) ?? '') ]
    .filter(([ name ]) => name)
    .sort((a, b) => b[ 1 ] - a[ 1 ])
    .slice(0, NAMED_APPS);
  const other =
    weekReads.length - ranked.reduce((sum, [ , count ]) => sum + count, 0);

  return {
    apps: [
      ...ranked.map(([ name, count ]) => ({ name, reads: count })),
      ...(other > 0 ? [{ name: 'other', reads: other }] : []),
    ],
    cut:          cutOf(inWeek.filter(isCounted)),
    days:         week,
    firstCounted,
    minutes:      minutesOf(inWeek),
    reads:        weekReads.length,
    savedMinutes: savedOf(weekReads),
    skipped:      parsed.length - lines.length,
  };
};

// an app's name when macOS cannot give one: the last part of its bundle id
export const lastPartOf = (bundleId: string) =>
  bundleId.split('.').at(-1) || bundleId;

type CutKind = (typeof CUT_KINDS)[ number ];
type Cut = Record<CutKind, { chars: number; times: number }>;

export interface ReadLine {
  app:          string | null;
  charsCut?:    Partial<Record<CutKind, number>>;
  engines:      string[];
  outcome:      'finished' | 'stopped' | 'overtaken' | 'unspoken';
  secondsHeard: number;
  time:         string;
  // none on a line written before the cut was counted
  timesCut?:    Partial<Record<CutKind, number>>;
  wordsHeard:   number;
}

interface WeekOptions {
  nameOf: (bundleId: string) => string | Promise<string>;
  now:    number;
  zone:   string;
}

export interface Day {
  // twelve two-hour stretches of the day, minutes heard in each
  bars:  number[];
  block: {
    engines:      { name: string; reads: number }[];
    longest:      { app: string; minutes: number } | null;
    reads:        number;
    savedMinutes: number;
  };
  counted:     boolean;
  date:        string;
  isToday:     boolean;
  minutes:     number;
  // each read's minutes heard, in the order they were read
  readMinutes: number[];
  reads:       number;
  unspoken:    number;
  weekday:     string;
}

export interface Week {
  apps:         { name: string; reads: number }[];
  // the counted lines' sums: none counted reads as «not counted yet», never 0
  cut:          Cut;
  days:         Day[];
  // the first local day any line counted the cut
  firstCounted: string | null;
  minutes:      number;
  reads:        number;
  savedMinutes: number;
  // lines that did not parse
  skipped:      number;
}
