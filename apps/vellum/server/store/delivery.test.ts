import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { describeHandover, describeThread } from '../../cli/words.ts';
import { answerBody } from '../../wire/index.ts';
import type { AnswerInput } from '../../wire/index.ts';
import {
  claimPush,
  clearRounds,
  leftOf,
  markAsks,
  markDelivered,
  readAsks,
  readJob,
  readJobLog,
  reopenAsk,
  sendToDesigner,
  takeInOld,
  threadsOfAsks,
  writeAnswer,
} from './index.ts';
import { appendLog, startLog } from './log-file.ts';
import { handoversFor } from './log.ts';

let job: string;

const pin = (...ids: string[]) =>
  writeFileSync(
    join(job, 'boards/a.dc.html'),
    ids.map((id) => `<p id="${ id }">pinned</p>`).join(''),
  );

const ask = (id: string, question: string, options = [ 'x', 'y' ]) => ({
  board: 'a.dc.html',
  id,
  kind:  'pick',
  options,
  question,
});

const writeAsks = (round: number, asks: object[]) =>
  writeFileSync(
    join(job, 'asks.json'),
    JSON.stringify({ asks, boards: 'boards', round }),
  );

/** what the designer reads: every handover so far, as `wait` prints it */
const printed = async () => {
  const log = await readJobLog(job);

  return (
    [ ...Map.groupBy(log.handovers, ({ handover }) => handover).values() ]
      .map((parts) => describeHandover(log, parts, 'job').join('\n'))
      // the mark line is run by the kit's walk
      .map((block) => block.replace(/\n {2}once a board.*$/u, ''))
  );
};

const firstAsk = async () => (await readJob(job)).asks[ 0 ];

beforeEach(() => {
  job = mkdtempSync(join(tmpdir(), 'loupe-delivery-'));
  mkdirSync(join(job, 'boards'));
  writeFileSync(
    join(job, 'boards/canvas.json'),
    JSON.stringify({ boards: { 'a.dc.html': { h: 1, w: 1, x: 0, y: 0 } } }),
  );
  pin('ask-1', 'ask-2');
  writeAsks(1, [ ask('ask-1', 'x or y?'), ask('ask-2', 'and now?') ]);
});

describe('a handover', () => {
  it('carries every note, not the last one alone', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'first',
      pick:    0,
    });
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'second',
      pick:    null,
    });
    await sendToDesigner(job);
    expect(await printed()).toEqual([
      'round 1 handed over (send to designer): 1 answer\n  ask-1@1: «x» — x or y?\n    note: first\n    note: second',
    ]);
  });

  it('keeps what it said when the answer changes before it is read', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    expect((await printed())[ 0 ]).toContain('ask-1@1: «x»');
  });

  it('tells the designer an answer was taken back, words after it included', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await reopenAsk(job, { id: 'ask-1' });
    await writeAnswer(job, { id: 'ask-1', note: 'not this', pick: null });
    const theyHave = async () => (await firstAsk())?.answer?.sentPick;
    expect(await theyHave()).toBe(0);
    await sendToDesigner(job);
    expect(await theyHave()).toBeUndefined();
    expect((await printed())[ 1 ]).toContain(
      'ask-1@2: taken back, open again — x or y?',
    );
    expect((await printed())[ 1 ]).not.toContain('not this');
  });

  it('leaves a note with no tick on an answer it told of, and gives it once, ticked', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await writeAnswer(job, { id: 'ask-1', note: 'left', pick: null });
    await writeAnswer(job, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    const left = (await firstAsk())?.answer?.notes ?? [];
    expect(left).toMatchObject([{ isSent: false, text: 'left' }]);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'left and edited',
      over:    left.map(({ id }) => id),
      pick:    null,
    });
    const [ , second, third ] = await printed();
    expect(second).toContain('ask-1@2: taken back, open again');
    expect(second).not.toContain('note:');
    expect(third).toContain(
      'ask-1@3: «x» — x or y?\n    note: left and edited',
    );
    expect(third?.split('note:')).toHaveLength(2);
  });

  it('says nothing of an answer unticked and ticked again', async () => {
    const tick = { id: 'ask-1', isReady: true, note: '', pick: 0 };
    await writeAnswer(job, tick);
    await sendToDesigner(job);
    await markAsks(job, { as: 'seen', asks: [ 'ask-1' ] });
    await writeAnswer(job, { ...tick, isReady: false });
    expect((await readJob(job)).unsent).toEqual([ 'ask-1' ]);
    await writeAnswer(job, tick);
    expect([ (await readJob(job)).unsent, (await firstAsk())?.state ]).toEqual([
      [],
      'read',
    ]);
  });

  it('takes an answer whose pin was away during the last one', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'keep me',
      pick:    0,
    });
    pin('ask-2');
    await writeAnswer(job, { id: 'ask-2', isReady: true, note: '', pick: 0 });
    pin('ask-1', 'ask-2');
    expect((await readJob(job)).unsent).toEqual([ 'ask-1' ]);
  });

  it('takes a staged answer its round left behind, with its question', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    pin('ask-3');
    writeAsks(2, [ ask('ask-3', 'something new?') ]);
    await sendToDesigner(job);
    expect((await printed())[ 0 ]).toContain('ask-1@1: «y» — x or y?');
  });

  it('of two rounds is given whole when a wait reads between its parts', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'old',
      pick:    0,
    });
    pin('ask-3');
    writeAsks(2, [ ask('ask-3', 'something new?') ]);
    await writeAnswer(job, {
      id:      'ask-3',
      isReady: true,
      note:    'new',
      pick:    0,
    });
    // the wait saw the older round's part alone and marked it
    const [ part ] = (await readJobLog(job)).handovers;
    await markDelivered(job, part?.id ?? '', process.pid);
    const { fresh } = handoversFor(
      await readJobLog(job),
      { before: new Set(), printed: new Set([ part?.id ?? '' ]) },
      () => false,
    );
    expect(
      describeHandover(await readJobLog(job), fresh, 'job').join('\n'),
    ).toContain('new');
  });

  it('is not made by a page from before the tick, which keeps its picks', async () => {
    const oldPage = (id: string) =>
      answerBody.parse({ id, isAnswer: true, note: `${ id } words`, pick: 1 });
    await writeAnswer(job, oldPage('ask-1'));
    await writeAnswer(job, oldPage('ask-2'));
    const { asks } = await readJob(job);
    expect([
      await printed(),
      asks.map((one) => [
        one.state,
        one.answer?.picked,
        one.answer?.notes[ 0 ]?.text,
      ]),
    ]).toEqual([
      [],
      [
        [ 'open', 'y', 'ask-1 words' ],
        [ 'open', 'y', 'ask-2 words' ],
      ],
    ]);
  });

  it('leaves a picked ask nobody ticked, whatever sends it', async () => {
    writeAsks(1, [
      ask('ask-1', 'x or y?'),
      ask('ask-2', 'and now?'),
      ask('ask-3', 'and then?'),
    ]);
    pin('ask-1', 'ask-2', 'ask-3');
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, { id: 'ask-2', note: '', pick: 0 });
    await writeAnswer(job, {
      id:      'ask-3',
      isReady: true,
      note:    '',
      pick:    'you decide',
      sendNow: true,
    });
    expect([ await printed(), (await readJob(job)).unsent ]).toEqual([
      [
        'round 1 handed over (send to designer): 2 answers\n  ask-1@1: «x» — x or y?\n  ask-3@1: you decide — and then?',
      ],
      [],
    ]);
  });

  it('takes a pick or a note nobody ticked once its round dropped the ask, and says so', async () => {
    writeAsks(1, [ ask('ask-1', 'x or y?'), ask('ask-2', 'and now?') ]);
    await writeAnswer(job, { id: 'ask-1', note: '', pick: 1 });
    await writeAnswer(job, { id: 'ask-2', note: 'wider', pick: null });
    const replies = async () => {
      const log = await readJobLog(job);

      return log.threads
        .map((thread) => describeThread(log, thread))
        .join('\n');
    };
    expect(await replies()).toContain('a note, not ticked + note: wider');
    pin('ask-3');
    writeAsks(2, [ ask('ask-3', 'something new?') ]);
    await sendToDesigner(job);
    const [ block ] = await printed();
    expect(block).toContain('ask-1@1: «y», not ticked');
    expect(block).toContain('ask-2@1: a note, not ticked');
    expect(await replies()).toContain('a note, not ticked + note: wider');
  });

  it('calls a note not ticked under an answer he took back, and never one he ticked later', async () => {
    writeAsks(1, [ ask('ask-1', 'x or y?'), ask('ask-2', 'and now?') ]);
    pin('ask-1', 'ask-2');
    await writeAnswer(job, { id: 'ask-2', note: 'wider', pick: null });
    await writeAnswer(job, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    null,
    });
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await printed();
    const log = await readJobLog(job);
    const second = log.threads.find((thread) => thread.ask === 'ask-2');
    expect(second && describeThread(log, second)).not.toContain('not ticked');

    await reopenAsk(job, { id: 'ask-1' });
    await writeAnswer(job, { id: 'ask-1', note: 'smaller', pick: null });
    pin('ask-3');
    writeAsks(2, [ ask('ask-3', 'something new?') ]);
    await sendToDesigner(job);
    const block = (await printed()).at(-1);
    expect(block).toContain(
      'ask-1@2: taken back, now a note, not ticked — x or y?\n    note: smaller',
    );
  });

  it('calls a pick ticked only when it is the one he ticked, whatever became of the note beside it', async () => {
    writeAsks(1, [ ask('ask-1', 'x or y?') ]);
    pin('ask-1');
    const say = async (
      pick: AnswerInput[ 'pick' ],
      more: Partial<AnswerInput> = {},
    ) => writeAnswer(job, { id: 'ask-1', note: '', pick, ...more });
    const replies = async () => {
      const log = await readJobLog(job);

      return log.threads.map((one) => describeThread(log, one)).join('\n');
    };
    await say(0);
    await say(0, { note: 'wider' });
    await say(1);
    await say(1, { isReady: true });
    expect(await replies()).toContain('«x», not ticked + note: wider');
    // back to it, and ticked: now it is
    await say(0, { isReady: true });
    expect(await replies()).not.toContain('«x», not ticked + note: wider');
  });

  it('tells a changed note once, as changed, and the old words stay on file', async () => {
    const say = async (note: string, pick: AnswerInput[ 'pick' ] = null) =>
      writeAnswer(job, {
        id:      'ask-1',
        isReady: true,
        note,
        over:    (await firstAsk())?.answer?.notes.map(({ id }) => id),
        pick,
      });
    await say('first try');
    await say('told');
    await sendToDesigner(job);
    await say('halfway');
    await say('told anew');
    await sendToDesigner(job);
    await say('', 1);
    await sendToDesigner(job);
    const [ , ...changes ] = await printed();
    expect(changes).toEqual([
      'round 1 handed over (send to designer): 1 answer\n  ask-1@2: his own answer — x or y?\n    note, changed, before it was «told»: told anew\n    he changed or took away this note since: a later handover says how',
      'round 1 handed over (send to designer): 1 answer\n  ask-1@3: «y» — x or y?\n    note taken away: «told anew»',
    ]);
    const log = await readJobLog(job);
    expect(
      log.threads[ 0 ]?.replies.flatMap((reply) =>
        reply.kind === 'answer' && reply.note ? [ reply.note ] : [],
      ),
    ).toEqual([ 'told', 'told anew' ]);
  });

  it('never tells words he changed before a send, nor a change he took back', async () => {
    const say = async (note: string, isReady = true) =>
      writeAnswer(job, {
        id:   'ask-1',
        isReady,
        note,
        over: note
          ? (await firstAsk())?.answer?.notes.map(({ id }) => id)
          : undefined,
        pick: null,
      });
    await say('told');
    await sendToDesigner(job);
    await say('never said');
    await say('new');
    await say('', false);
    await sendToDesigner(job);
    await say('');
    await sendToDesigner(job);
    await say('newer');
    await say('new');
    const { length } = (await readJobLog(job)).handovers;
    await sendToDesigner(job);
    expect((await readJobLog(job)).handovers).toHaveLength(length);
    const all = (await printed()).join('\n');
    expect(all).not.toContain('never said');
    expect(all.split('\n').filter((line) => line.includes('ask-1@'))).toEqual([
      expect.stringContaining('ask-1@1: his own answer'),
      expect.stringContaining('ask-1@2: taken back, open again'),
      expect.stringContaining('ask-1@3: his own answer'),
    ]);
    expect(all).toContain('note, changed, before it was «told»: new');
  });

  it('takes changes made while it was away: over one that ended as it began too', async () => {
    const say = async (key: string, note: string, over?: string) =>
      writeAnswer(job, {
        id:      'ask-1',
        isReady: true,
        key,
        note,
        over:    over === undefined ? undefined : [ over ],
        pick:    null,
      });
    await say('one', 'told');
    await sendToDesigner(job);
    await say('two', 'told?', 'one');
    await say('three', 'told', 'two');
    await say('four', 'new', 'three');
    expect((await firstAsk())?.answer?.notes).toMatchObject([{ text: 'new' }]);
    await sendToDesigner(job);
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «told»: new',
    );
  });

  it('never tells words he changed in a later round before any send', async () => {
    const say = async (note: string, isReady = true) =>
      writeAnswer(job, {
        id:   'ask-1',
        isReady,
        note,
        over: note
          ? (await firstAsk())?.answer?.notes.map(({ id }) => id)
          : undefined,
        pick: null,
      });
    const nextRound = (round: number) =>
      writeAsks(round, [ ask('ask-1', 'x or y?'), ask('ask-2', 'and now?') ]);
    await say('first try');
    nextRound(2);
    await say('told');
    await sendToDesigner(job);
    await say('second try');
    nextRound(3);
    await say('told anew');
    await say('', false);
    await sendToDesigner(job);
    await say('');
    await sendToDesigner(job);
    const all = (await printed()).join('\n');
    expect(all).not.toContain('try');
    expect(all).toContain('note: told');
    expect(all).toContain('note, changed, before it was «told»: told anew');
    expect((await firstAsk())?.answer?.notes).toMatchObject([
      { isSent: true, text: 'told anew' },
    ]);
  });

  it('still tells a change as one once a round between is cleared, or another server sent it meanwhile', async () => {
    const say = async (note: string, id = 'ask-1', isReady = true) =>
      writeAnswer(job, {
        id,
        isReady,
        note,
        over: (await readJob(job)).asks
          .find((one) => one.id === id)
          ?.answer?.notes.map((one) => one.id),
        pick: null,
      });
    const nextRound = (round: number) =>
      writeAsks(round, [ ask('ask-1', 'x or y?'), ask('ask-2', 'and now?') ]);
    await say('one');
    await sendToDesigner(job);
    nextRound(2);
    await say('two');
    nextRound(3);
    await say('three');
    await sendToDesigner(job);
    // the file of the round between is gone
    writeFileSync(join(job, 'replies/round-2.jsonl'), '');
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «one»: three',
    );
    expect((await firstAsk())?.answer?.notes).toMatchObject([
      { text: 'three' },
    ]);

    await say('four');
    const path = join(job, 'replies/round-3.jsonl');
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replaceAll(/,"told":\[[^\]]*\]/gu, ''),
    );
    await sendToDesigner(job);
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «three»: four',
    );
  });

  it('is not made by a note saved on leaving the line', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, {
      id:   'ask-2',
      note: 'half a thou',
      pick: null,
    });
    expect(await printed()).toEqual([]);
  });
});

describe('a mark', () => {
  it('takes many, and names the ones it cannot mark', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, { id: 'ask-2', isReady: true, note: '', pick: 0 });
    // a second version of it: the first one is old now
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    const { marked, refused } = await markAsks(job, {
      as:   'seen',
      asks: [ 'ask-1@1', 'ask-9', 'ask-2@1' ],
    });
    expect([
      marked,
      refused.map((one) => one.ask),
      (await readJob(job)).asks.map((one) => one.state),
    ]).toEqual([[ 'ask-2@1' ], [ 'ask-1@1', 'ask-9' ], [ 'answered', 'read' ]]);
  });
});

describe('a pick', () => {
  it('names the same option after the designer reorders them', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    writeAsks(1, [ ask('ask-1', 'x or y?', [ 'y', 'x' ]) ]);
    expect((await firstAsk())?.answer?.pick).toBe(1);
  });

  it('is refused when its option changed under the click', async () => {
    await expect(
      writeAnswer(job, {
        id:      'ask-1',
        isReady: true,
        note:    '',
        option:  'y',
        pick:    0,
      }),
    ).rejects.toThrow('pick again');
  });
});

describe('a reused ask id', () => {
  it('is refused by name when it kept its old round', async () => {
    await claimPush(job);
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    writeAsks(2, [{ ...ask('ask-1', 'a new question?'), round: 1 }]);
    await expect(claimPush(job)).rejects.toThrow(
      'ask-1 asks something new under an old round',
    );
  });

  it('is taken again in the round after, while it waits for its answer', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    writeAsks(3, [{ ...ask('ask-1', 'a new question?'), round: 2 }]);
    await claimPush(job);
    expect((await readAsks(job)).pushed).toBe(3);
  });

  it('hands over the old answer and the new one apart', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'old',
      pick:    0,
    });
    writeAsks(2, [ ask('ask-1', 'a new question?') ]);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'new',
      pick:    1,
    });
    expect(await printed()).toEqual([
      'round 2 handed over (all answered): 2 answers\n  ask-1@1: «x» — x or y?\n    note: old\n  ask-1@2: «y» — a new question?\n    note: new',
    ]);
  });
});

describe('what is left for the designer', () => {
  it('reads as read once printed, and is left until it is applied or taken back', async () => {
    const left = async () => {
      const log = await readJobLog(job);
      const asks = await readAsks(job);

      return leftOf(log, threadsOfAsks(asks, log, new Set())).map(
        ({ name }) => name,
      );
    };
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, { id: 'ask-2', isReady: true, note: '', pick: 0 });
    const [ handover ] = (await readJobLog(job)).handovers;
    expect([ await left(), (await firstAsk())?.state ]).toEqual([[], 'answered' ]);

    await markDelivered(job, handover?.id ?? '', 1);
    expect([ await left(), (await firstAsk())?.state ]).toEqual([
      [ 'ask-1@1', 'ask-2@1' ],
      'read',
    ]);

    await markAsks(job, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await reopenAsk(job, { id: 'ask-2' });
    expect(await left()).toEqual([]);
  });
});

describe('the log', () => {
  it('takes a note saved again after a lost reply only once', async () => {
    const save = {
      id:   'ask-1',
      key:  'k1',
      note: 'once',
      pick: null,
    };
    await writeAnswer(job, save);
    await writeAnswer(job, save);
    expect((await firstAsk())?.answer?.notes).toHaveLength(1);
  });

  it('takes a press heard before no second time, and ends the handover it was cut from', async () => {
    const tick = { id: 'ask-1', isReady: true, key: 'k1', note: '', pick: 0 };
    await writeAnswer(job, tick);
    await writeAnswer(job, { id: 'ask-1', key: 'k2', note: '', pick: 1 });
    // newer words stand
    await writeAnswer(job, tick);
    expect((await firstAsk())?.answer?.picked).toBe('y');

    const last = { ...tick, id: 'ask-2', key: 'k4' };
    await writeAnswer(job, { ...tick, key: 'k3' });
    await writeAnswer(job, last);
    const path = join(job, 'replies/round-1.jsonl');
    const lines = readFileSync(path, 'utf8').trim().split('\n');
    // killed after the tick's line, before the handover's
    writeFileSync(path, `${ lines.slice(0, -1).join('\n') }\n`);
    expect(await printed()).toEqual([]);
    await writeAnswer(job, last);
    await writeAnswer(job, last);
    expect(await printed()).toHaveLength(1);

    await reopenAsk(job, { id: 'ask-1', key: 'k5' });
    await reopenAsk(job, { id: 'ask-1', key: 'k5' });
    await sendToDesigner(job, 'k6');
    await sendToDesigner(job, 'k6');
    expect(await printed()).toHaveLength(2);
  });

  it('refuses no press that landed, whatever the designer changed since', async () => {
    const press = {
      id:     'ask-1',
      key:    'landed',
      note:   '',
      option: 'x',
      pick:   0,
    };
    await writeAnswer(job, press);
    writeAsks(1, [ ask('ask-1', 'x or y?', [ 'x, but smaller', 'y' ]) ]);
    pin();
    await expect(writeAnswer(job, press)).resolves.toBeUndefined();

    pin('ask-1');
    const unpick = { id: 'ask-1', key: 'unpicked', note: '', pick: 'none' };
    await writeAnswer(job, answerBody.parse(unpick));
    pin();
    await expect(
      writeAnswer(job, answerBody.parse(unpick)),
    ).resolves.toBeUndefined();
  });

  it('asks again before it changes an answer that was applied since he looked', async () => {
    const pick = { id: 'ask-1', isReady: true, note: '', pick: 0 };
    await writeAnswer(job, pick);
    await sendToDesigner(job);
    await markAsks(job, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await expect(
      writeAnswer(job, { ...pick, pick: 1, sawApplied: '' }),
    ).rejects.toThrow('applied in v2 since');
    await writeAnswer(job, { ...pick, pick: 1, sawApplied: 'v2' });
    expect((await firstAsk())?.answer?.picked).toBe('y');
  });

  it('reads what two servers wrote twice as said once', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'once',
      pick:    0,
    });
    await sendToDesigner(job);
    const path = join(job, 'replies/round-1.jsonl');
    const [ reply, sent ] = readFileSync(path, 'utf8').trim().split('\n');
    appendFileSync(path, `${ reply }\n${ sent?.replace('"id":"', '"id":"2') }\n`);
    expect([
      (await printed()).length,
      (await firstAsk())?.answer?.notes.length,
    ]).toEqual([ 1, 1 ]);
  });

  it('loses only the line a crash cut short', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'before',
      pick:    null,
    });
    appendFileSync(join(job, 'replies/round-1.jsonl'), '{"kind":"answ');
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'after',
      pick:    null,
    });
    const notes = (await firstAsk())?.answer?.notes ?? [];
    expect(notes.map((note) => note.text)).toEqual([ 'before', 'after' ]);
    expect((await readJob(job)).brokenReplies).toEqual([
      'round-1.jsonl line 2',
    ]);
  });

  it('keeps every line when two writers add at once', async () => {
    const line = (id: string) => ({
      ask:      'ask-1',
      at:       '2026-12-22T12:00:00.000Z',
      author:   'dima',
      id,
      kind:     'answer' as const,
      note:     'n'.repeat(5000),
      pick:     null,
      question: 'x or y?',
      ready:    false,
      rev:      'abcdef12',
      round:    1,
    });
    await Promise.all(
      Array.from({ length: 40 }, (_, index) =>
        appendLog(job, 1, [ line(`line-${ index }`) ]),
      ),
    );
    expect((await readJobLog(job)).threads[ 0 ]?.replies).toHaveLength(40);
  });

  it('takes an old answers.json in once and leaves it as it was', async () => {
    const old = JSON.stringify({
      answers: {
        'ask-1': {
          at:    '2026-10-02T12:00:00.000Z',
          notes: [{ at: '2026-10-02T11:00:00.000Z', text: 'old note' }],
          pick:  1,
          rev:   'abcdef12',
        },
      },
      sent: [],
    });
    writeFileSync(join(job, 'answers.json'), old);
    const first = (await firstAsk())?.answer;
    // the designer's command reads too, and it writes nothing
    expect(readdirSync(job)).not.toContain('replies');
    await takeInOld(job);
    expect(readdirSync(job)).toContain('replies');
    // a second server that saw no log yet comes to start it too
    await startLog(job, []).catch(() => undefined);
    expect([
      (await firstAsk())?.answer,
      readFileSync(join(job, 'answers.json'), 'utf8'),
    ]).toEqual([ first, old ]);
    expect(first).toMatchObject({ pick: 1 });
  });
});

describe('an old answers.json', () => {
  const importOld = (answers: object, round = 1) => {
    writeFileSync(
      join(job, 'answers.json'),
      JSON.stringify({ answers, sent: [] }),
    );
    writeAsks(round, [
      {
        ...ask('ask-1', 'x or y?'),
        applied: { at: '2026-10-02T12:00:00.000Z', in: 'v2' },
      },
      ask('ask-2', 'and now?'),
    ]);
  };

  it('keeps an ask open that was applied, then reopened', async () => {
    importOld({ 'ask-1': { notes: [], pick: null, rev: 'a' } });
    expect((await firstAsk())?.state).toBe('open');
  });

  it('keeps an ask open that waits since before the log', async () => {
    importOld({}, 3);
    await takeInOld(job);
    const file = JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8'));
    writeAsks(4, file.asks);
    expect((await readJob(job)).asks[ 1 ]?.state).toBe('open');
  });
});

describe('clearing', () => {
  /** round 1 answered and handed over, round 2 asked; the bin is a plain delete here */
  const finishRound = async () => {
    await claimPush(job);
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, { id: 'ask-2', isReady: true, note: '', pick: 0 });
    const file = JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8'));
    pin('ask-1', 'ask-2', 'ask-3');
    writeAsks(2, [ ...file.asks, ask('ask-3', 'something new?') ]);
  };
  const clear = () =>
    clearRounds(job, async (paths) => {
      for (const path of paths) rmSync(path);
    });
  const states = async () => (await readJob(job)).asks.map((one) => one.state);

  it('refuses a round no wait has printed', async () => {
    await finishRound();
    expect(await clear()).toEqual({
      cleared: [],
      kept:    [{ round: 1, why: 'it holds a handover no wait has printed' }],
    });
  });

  it('leaves the old asks closed and the new one open', async () => {
    await finishRound();
    const [ handover ] = (await readJobLog(job)).handovers;
    await markDelivered(job, handover?.id ?? '', process.pid);
    await clear();
    expect(await states()).toEqual([ 'cleared', 'cleared', 'open' ]);
  });

  it('takes a pick off an ask opened again whose round is gone, with no tick on nothing', async () => {
    await finishRound();
    await reopenAsk(job, { id: 'ask-1' });
    rmSync(join(job, 'replies/round-1.jsonl'));

    for (const pick of [ 1, 'none' ] as const)
      await writeAnswer(job, { id: 'ask-1', note: '', pick });

    expect(await firstAsk()).toMatchObject({ stand: 'taken back' });
  });

  it('keeps a round whose ask is open and holds his notes', async () => {
    await claimPush(job);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'thinking about it',
      pick:    null,
    });
    await sendToDesigner(job);
    await reopenAsk(job, { id: 'ask-1' });
    await sendToDesigner(job);

    for (const { id } of (await readJobLog(job)).handovers)
      await markDelivered(job, id, process.pid);

    const file = JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8'));
    writeAsks(2, file.asks);
    expect((await clear()).kept).toEqual([
      { round: 1, why: "ask-1 is still open and holds dima's replies" },
    ]);
  });

  it('never renumbers the versions the designer was given', async () => {
    await finishRound();
    const [ first ] = (await readJobLog(job)).handovers;
    const old = await printed();
    writeAsks(2, [ ask('ask-1', 'a new question?') ]);
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    await markDelivered(job, first?.id ?? '', process.pid);
    expect((await clear()).cleared).toEqual([ 1 ]);
    expect([ old[ 0 ], (await printed())[ 0 ] ]).toEqual([
      expect.stringContaining('ask-1@1: «x»'),
      expect.stringContaining('ask-1@2: «y»'),
    ]);
  });

  it('keeps the round an answer ticked again still leans on', async () => {
    await finishRound();
    const [ handover ] = (await readJobLog(job)).handovers;
    await markDelivered(job, handover?.id ?? '', process.pid);
    const tick = { id: 'ask-1', isReady: true, note: '', pick: null };
    await writeAnswer(job, { ...tick, isReady: false });
    await writeAnswer(job, tick);
    await clear();
    expect((await readJob(job)).unsent).toEqual([]);
  });

  it('keeps a round with a line it cannot read', async () => {
    await finishRound();
    const [ handover ] = (await readJobLog(job)).handovers;
    await markDelivered(job, handover?.id ?? '', process.pid);
    appendFileSync(join(job, 'replies/round-1.jsonl'), '{"kind":"answer"\n');
    expect((await clear()).kept).toMatchObject([
      { round: 1, why: expect.stringContaining('cannot be read') },
    ]);
  });

  it('never takes a round it cannot open for an empty one', async () => {
    await finishRound();
    rmSync(join(job, 'replies/round-1.jsonl'));
    mkdirSync(join(job, 'replies/round-1.jsonl'));
    await expect(readJobLog(job)).rejects.toThrow('EISDIR');
  });

  it('leaves an ask nobody answered open', async () => {
    await claimPush(job);
    const file = JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8'));
    writeAsks(2, file.asks);
    await clear();
    expect(await states()).toEqual([ 'open', 'open' ]);
  });

  it('by hand never brings an old answers.json back', async () => {
    writeFileSync(
      join(job, 'answers.json'),
      JSON.stringify({
        answers: {
          'ask-1': { at: '2026-10-02T12:00:00.000Z', pick: 0, rev: 'a' },
        },
        sent: [],
      }),
    );
    await takeInOld(job);
    rmSync(join(job, 'replies'), { recursive: true });
    // the designer writes the next round from scratch, with no stamp left
    writeAsks(2, [ ask('ask-1', 'something new?') ]);
    expect((await readJobLog(job)).threads).toEqual([]);
  });
});

describe('two waits at once', () => {
  const handOver = async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    const [ handover ] = (await readJobLog(job)).handovers;
    await markDelivered(job, handover?.id ?? '', process.pid);

    return handover;
  };

  it('both print a handover, whoever marks it first', async () => {
    const { before } = handoversFor(
      await readJobLog(job),
      { before: undefined, printed: new Set() },
      () => true,
    );
    const handover = await handOver();
    const { shared } = handoversFor(
      await readJobLog(job),
      { before, printed: new Set() },
      () => true,
    );
    expect(shared).toEqual([ handover ]);
  });

  it('say again what a forgotten one took before the new one came', async () => {
    const handover = await handOver();
    const { taken } = handoversFor(
      await readJobLog(job),
      { before: undefined, printed: new Set() },
      ({ pid }) => pid === process.pid,
    );
    expect(taken).toEqual([ handover ]);
  });
});
