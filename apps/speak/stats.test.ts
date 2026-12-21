import { describe, expect, it } from 'vitest';

import { lastPartOf, type ReadLine, weekOf } from './stats.ts';

const ZONE = 'Europe/Kyiv';
// thursday 3 Dec 2026, 16:00 in Kyiv
const NOW = Date.parse('2026-12-03T14:00:00Z');
const NAMES: Record<string, string> = {
  'com.anthropic.claudefordesktop': 'Claude',
  'com.google.Chrome':              'Google Chrome',
  'com.tinyspeck.slackmacgap':      'Slack',
  'com.todesktop.230313mzl4w4u92':  'Cursor',
};

const line = (time: string, fields: Partial<ReadLine> = {}): ReadLine => ({
  app:          'com.anthropic.claudefordesktop',
  engines:      [ 'kokoro' ],
  outcome:      'finished',
  secondsHeard: 60,
  time,
  wordsHeard:   238,
  ...fields,
});

const fileOf = (...lines: (ReadLine | string)[]) =>
  lines
    .map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry)))
    .join('\n');

const week = (file: string, asked: string[] = []) =>
  weekOf(file, {
    nameOf: (id) => {
      asked.push(id);

      return NAMES[ id ] ?? lastPartOf(id);
    },
    now:  NOW,
    zone: ZONE,
  });

const today = (result: Awaited<ReturnType<typeof week>>) =>
  result.days.find((day) => day.isToday);

describe('the week from the read records', () => {
  it('counts a read once it spoke a word, overtaken or stopped included', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T08:00:00Z', { wordsHeard: 0 }),
        line('2026-12-03T08:01:00Z', { outcome: 'overtaken', wordsHeard: 3 }),
        line('2026-12-03T08:02:00Z', { outcome: 'stopped', wordsHeard: 5 }),
      ),
    );
    expect(result.reads).toBe(2);
    expect(today(result)?.reads).toBe(2);
  });

  it('takes minutes from what was heard and saves words heard ÷ 238', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T08:00:00Z', { secondsHeard: 90, wordsHeard: 476 }),
        line('2026-12-03T08:05:00Z', { secondsHeard: 30, wordsHeard: 119 }),
      ),
    );
    expect(result.minutes).toBe(2);
    expect(result.savedMinutes).toBe(2.5);
  });

  it('cuts a day at his local midnight', async () => {
    const result = await week(fileOf(line('2026-12-01T22:30:00Z')));
    expect(result.days.find((day) => day.reads)?.date).toBe('2026-12-02');
  });

  it('is the last seven local days, today last and marked', async () => {
    const result = await week('');
    expect(result.days.map((day) => day.date)).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
    expect(result.days.map((day) => day.isToday)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(result.days.at(-1)?.weekday).toBe('thu');
  });

  it('holds twelve two-hour bars a day of minutes heard', async () => {
    // 09:10 and 09:50 in Kyiv share the 8–10 bar, 23:30 is the last
    const result = await week(
      fileOf(
        line('2026-12-03T07:10:00Z', { secondsHeard: 60 }),
        line('2026-12-03T07:50:00Z', { secondsHeard: 120 }),
        line('2026-12-02T21:30:00Z', { secondsHeard: 30 }),
      ),
    );
    const bars = result.days.at(-2)?.bars;
    expect(today(result)?.bars).toEqual([ 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0 ]);
    expect(bars).toHaveLength(12);
    expect(bars?.at(-1)).toBe(0.5);
  });

  it('holds each read’s minutes in the order they were read, an unspoken read left out', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T07:10:00Z', { secondsHeard: 60 }),
        line('2026-12-03T07:20:00Z', {
          engines:      [],
          outcome:      'unspoken',
          secondsHeard: 0,
          wordsHeard:   0,
        }),
        line('2026-12-03T07:50:00Z', { secondsHeard: 120 }),
      ),
    );
    expect(today(result)?.readMinutes).toEqual([ 1, 2 ]);
    expect(result.days[ 0 ]?.readMinutes).toEqual([]);
  });

  it('names the top four apps by reads, the rest and the socket read fold into «other»', async () => {
    const asked: string[] = [];
    const reads = [
      ...Array.from({ length: 5 }, () => 'com.anthropic.claudefordesktop'),
      ...Array.from({ length: 4 }, () => 'com.google.Chrome'),
      ...Array.from({ length: 3 }, () => 'com.todesktop.230313mzl4w4u92'),
      ...Array.from({ length: 2 }, () => 'com.tinyspeck.slackmacgap'),
      'org.example.Notes',
      null,
    ].map((app, index) =>
      line(`2026-12-03T08:${ String(index).padStart(2, '0') }:00Z`, { app }),
    );
    const result = await week(fileOf(...reads, ...reads), asked);
    expect(result.apps).toEqual([
      { name: 'Claude', reads: 10 },
      { name: 'Google Chrome', reads: 8 },
      { name: 'Cursor', reads: 6 },
      { name: 'Slack', reads: 4 },
      { name: 'other', reads: 4 },
    ]);
    expect(asked.toSorted()).toEqual(
      [ ...Object.keys(NAMES), 'org.example.Notes' ].toSorted(),
    );
  });

  it('shows an id macOS cannot name by its last part', () => {
    expect(lastPartOf('org.example.Notes')).toBe('Notes');
  });

  it('names a day’s longest read with its app and shows system as macOS', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T08:00:00Z', { engines: [ 'kokoro' ], secondsHeard: 60 }),
        line('2026-12-03T08:05:00Z', {
          app:          'com.google.Chrome',
          engines:      [ 'kokoro', 'system' ],
          secondsHeard: 360,
        }),
      ),
    );
    expect(today(result)?.block).toEqual({
      engines: [
        { name: 'kokoro', reads: 2 },
        { name: 'macOS', reads: 1 },
      ],
      longest:      { app: 'Google Chrome', minutes: 6 },
      reads:        2,
      savedMinutes: 2,
    });
  });

  it('counts a finished read no engine spoke as unspoken on its day, never a read', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T08:00:00Z', {
          engines:      [],
          outcome:      'unspoken',
          secondsHeard: 0,
          wordsHeard:   0,
        }),
      ),
    );
    expect(today(result)).toMatchObject({ reads: 0, unspoken: 1 });
  });

  it('skips a line that does not parse and counts it', async () => {
    const result = await week(
      fileOf(
        line('2026-12-03T08:00:00Z'),
        JSON.stringify({ ...line('2026-12-03T08:01:00Z'), app: 5 }),
        JSON.stringify({
          ...line('2026-12-03T08:02:00Z'),
          charsCut: { paths: 'abc' },
        }),
        '{"time": 3',
        JSON.stringify(line('not a time')),
      ),
    );
    expect(result.reads).toBe(1);
    expect(result.skipped).toBe(4);
  });

  it('sums a file mixing lines with and without the cut, the day counted from the lines that have it', async () => {
    const result = await week(
      fileOf(
        line('2026-12-02T08:00:00Z'),
        line('2026-12-03T08:00:00Z'),
        line('2026-12-03T08:05:00Z', {
          charsCut: { gitHashes: 16, paths: 34 },
          timesCut: { gitHashes: 2, paths: 1 },
        }),
      ),
    );
    expect(result.cut.paths).toEqual({ chars: 34, times: 1 });
    expect(result.cut.gitHashes).toEqual({ chars: 16, times: 2 });
    expect(result.cut.pids).toEqual({ chars: 0, times: 0 });
    expect(result.days.slice(-2).map((day) => day.counted)).toEqual([
      false,
      true,
    ]);
    expect(result.firstCounted).toBe('2026-12-03');
  });

  it('names the first counted day from before the week, and asks no name for a line older than the week', async () => {
    const asked: string[] = [];
    const result = await week(
      fileOf(
        line('2026-11-01T08:00:00Z', {
          app:      'org.example.Old',
          charsCut: {},
          timesCut: {},
        }),
        line('2026-12-03T08:00:00Z'),
      ),
      asked,
    );
    expect(result.firstCounted).toBe('2026-11-01');
    expect(asked).toEqual([ 'com.anthropic.claudefordesktop' ]);
  });

  it('reads a week written before the cut was counted as not counted, never zero', async () => {
    const result = await week(fileOf(line('2026-12-03T08:00:00Z')));
    expect(result.firstCounted).toBeNull();
    expect(result.days.some((day) => day.counted)).toBe(false);
  });
});
