import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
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
  designCommentsToAgents,
  heldOf,
  leftOf,
  markDecisions,
  markDelivered,
  markRepliesRead,
  movedOnDisk,
  readDecisions,
  readDesign,
  readDesignLog,
  reopenDecision,
  sendToDesigner,
  spendCalls,
  threadsOfDecisions,
  unreadOf,
  writeAnswer,
  writeDesignComments,
} from './index.ts';
import { appendLog } from './log-file.ts';
import { handoversFor } from './log.ts';

let design: string;

const pin = (...ids: string[]) =>
  writeFileSync(
    join(design, 'screens/a.dc.html'),
    ids.map((id) => `<p id="${ id }">pinned</p>`).join(''),
  );

const decision = (id: string, question: string, options = [ 'x', 'y' ]) => ({
  screen: 'a.dc.html',
  id,
  kind:   'pick',
  options,
  question,
});

const writeDecisions = (round: number, decisions: object[]) =>
  writeFileSync(
    join(design, 'decisions.json'),
    JSON.stringify({ decisions, screens: 'screens', round }),
  );

/** what the designer reads: every handover so far, as `wait` prints it */
const printed = async () => {
  const log = await readDesignLog(design);

  return (
    [ ...Map.groupBy(log.handovers, ({ handover }) => handover).values() ]
      .map((parts) => describeHandover(log, parts, 'design').join('\n'))
      // the mark line is run by the kit's walk
      .map((block) => block.replace(/\n {2}once a screen.*$/u, ''))
  );
};

const firstDecision = async () => (await readDesign(design)).decisions[ 0 ];

beforeEach(() => {
  design = mkdtempSync(join(tmpdir(), 'lens-delivery-'));
  mkdirSync(join(design, 'screens'));
  writeFileSync(
    join(design, 'screens/canvas.json'),
    JSON.stringify({ boards: { 'a.dc.html': { h: 1, w: 1, x: 0, y: 0 } } }),
  );
  pin('ask-1', 'ask-2');
  writeDecisions(1, [
    decision('ask-1', 'x or y?'),
    decision('ask-2', 'and now?'),
  ]);
});

describe('a handover', () => {
  it('carries every note, not the last one alone', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'first',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'second',
      pick:    null,
    });
    await sendToDesigner(design);
    expect(await printed()).toEqual([
      'round 1 handed over (send to designer): 1 answer\n  decision-1@1: «x» — x or y?\n    note: first\n    note: second',
    ]);
  });

  it('keeps what it said when the answer changes before it is read', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    expect((await printed())[ 0 ]).toContain('decision-1@1: «x»');
  });

  it('tells the designer an answer was taken back, and nothing of the words after it', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await reopenDecision(design, { id: 'ask-1' });
    const theyHave = async () => (await firstDecision())?.heard;
    expect(await theyHave()).toMatchObject({ pick: 'x', ready: true });
    await sendToDesigner(design);
    expect(await theyHave()).toMatchObject({ ready: false });
    await writeAnswer(design, { id: 'ask-1', note: 'not this', pick: null });
    await sendToDesigner(design);
    expect(await printed()).toHaveLength(2);
    expect((await printed())[ 1 ]).toContain(
      'decision-1@2: taken back, open again — x or y?',
    );
    expect((await printed())[ 1 ]).not.toContain('not this');
  });

  it('leaves a note with no tick on an answer it told of, and gives it once, ticked', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await writeAnswer(design, { id: 'ask-1', note: 'left', pick: null });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    const left = (await firstDecision())?.answer?.notes ?? [];
    expect(left).toMatchObject([{ isSent: false, text: 'left' }]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'left and edited',
      over:    left.map(({ id }) => id),
      pick:    null,
      sendNow: true,
    });
    const [ , second, third ] = await printed();
    expect(second).not.toContain('ask-1');
    expect(third).toContain(
      'decision-1@2: «x» — x or y?\n    note: left and edited',
    );
    expect(third?.split('note:')).toHaveLength(2);
  });

  it('says nothing of an answer unticked and ticked again', async () => {
    const tick = { id: 'ask-1', isReady: true, note: '', pick: 0 };
    await writeAnswer(design, tick);
    await sendToDesigner(design);
    await markDecisions(design, { as: 'seen', decisions: [ 'ask-1' ] });
    await writeAnswer(design, { ...tick, isReady: false });
    expect((await readDesign(design)).unsent).toEqual([ 'ask-1' ]);
    await writeAnswer(design, tick);
    expect([
      (await readDesign(design)).unsent,
      (await firstDecision())?.state,
    ]).toEqual([[], 'read' ]);
  });

  it('takes an answer whose pin was away during the last one', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'keep me',
      pick:    0,
    });
    pin('ask-2');
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    pin('ask-1', 'ask-2');
    expect((await readDesign(design)).unsent).toEqual([ 'ask-1' ]);
  });

  it('takes a staged answer its round left behind, with its question', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    pin('ask-3');
    writeDecisions(2, [ decision('ask-3', 'something new?') ]);
    await sendToDesigner(design);
    expect((await printed())[ 0 ]).toContain('decision-1@1: «y» — x or y?');
  });

  it('of two rounds is given whole when a wait reads between its parts', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'old',
      pick:    0,
    });
    pin('ask-3');
    writeDecisions(2, [ decision('ask-3', 'something new?') ]);
    await writeAnswer(design, {
      id:      'ask-3',
      isReady: true,
      note:    'new',
      pick:    0,
      sendNow: true,
    });
    // the wait saw the older round's part alone and marked it
    const [ part ] = (await readDesignLog(design)).handovers;
    await markDelivered(design, part?.id ?? '', process.pid);
    const { fresh } = handoversFor(
      await readDesignLog(design),
      { before: new Set(), printed: new Set([ part?.id ?? '' ]) },
      () => false,
    );
    expect(
      describeHandover(await readDesignLog(design), fresh, 'design').join('\n'),
    ).toContain('new');
  });

  it('is not made by a page from before the tick, which keeps its picks', async () => {
    const oldPage = (id: string) =>
      answerBody.parse({ id, isAnswer: true, note: `${ id } words`, pick: 1 });
    await writeAnswer(design, oldPage('ask-1'));
    await writeAnswer(design, oldPage('ask-2'));
    const { decisions } = await readDesign(design);
    expect([
      await printed(),
      decisions.map((one) => [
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

  it('leaves a picked decision nobody ticked, whatever sends it', async () => {
    writeDecisions(1, [
      decision('ask-1', 'x or y?'),
      decision('ask-2', 'and now?'),
      decision('ask-3', 'and then?'),
    ]);
    pin('ask-1', 'ask-2', 'ask-3');
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, { id: 'ask-2', note: '', pick: 0 });
    await writeAnswer(design, {
      id:      'ask-3',
      isReady: true,
      note:    '',
      pick:    'you decide',
      sendNow: true,
    });
    expect([ await printed(), (await readDesign(design)).unsent ]).toEqual([
      [
        'round 1 handed over (send to designer): 2 answers\n  decision-1@1: «x» — x or y?\n  decision-3@1: you decide — and then?',
      ],
      [],
    ]);
  });

  it('takes a pick or a note nobody ticked once its round dropped the decision, and says so', async () => {
    writeDecisions(1, [
      decision('ask-1', 'x or y?'),
      decision('ask-2', 'and now?'),
    ]);
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 1 });
    await writeAnswer(design, { id: 'ask-2', note: 'wider', pick: null });
    const replies = async () => {
      const log = await readDesignLog(design);

      return log.threads
        .map((thread) => describeThread(log, heldOf(log, thread)))
        .join('\n');
    };
    expect(await replies()).toContain('a note, not ticked + note: wider');
    pin('ask-3');
    writeDecisions(2, [ decision('ask-3', 'something new?') ]);
    await sendToDesigner(design);
    const [ block ] = await printed();
    expect(block).toContain('decision-1@1: «y», not ticked');
    expect(block).toContain('decision-2@1: a note, not ticked');
    expect(await replies()).toContain('a note, not ticked + note: wider');
  });

  it('calls a note not ticked under an answer he took back, and never one he ticked later', async () => {
    writeDecisions(1, [
      decision('ask-1', 'x or y?'),
      decision('ask-2', 'and now?'),
    ]);
    pin('ask-1', 'ask-2');
    await writeAnswer(design, { id: 'ask-2', note: 'wider', pick: null });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    null,
    });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    const log = await readDesignLog(design);
    const second = log.threads.find((thread) => thread.decision === 'ask-2');
    expect(second && describeThread(log, heldOf(log, second))).not.toContain(
      'not ticked',
    );

    await reopenDecision(design, { id: 'ask-1' });
    await writeAnswer(design, { id: 'ask-1', note: 'smaller', pick: null });
    pin('ask-3');
    writeDecisions(2, [ decision('ask-3', 'something new?') ]);
    await sendToDesigner(design);
    const block = (await printed()).at(-1);
    expect(block).toContain(
      'decision-1@2: taken back, now «x», not ticked — x or y?\n    note: smaller',
    );
  });

  it('calls a pick ticked only when it is the one he ticked, whatever became of the note beside it', async () => {
    writeDecisions(1, [ decision('ask-1', 'x or y?') ]);
    pin('ask-1');
    const say = async (
      pick: AnswerInput[ 'pick' ],
      more: Partial<AnswerInput> = {},
    ) => writeAnswer(design, { id: 'ask-1', note: '', pick, ...more });
    const replies = async () => {
      const log = await readDesignLog(design);

      return log.threads
        .map((one) => describeThread(log, heldOf(log, one)))
        .join('\n');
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
      writeAnswer(design, {
        id:      'ask-1',
        isReady: true,
        note,
        over:    (await firstDecision())?.answer?.notes.map(({ id }) => id),
        pick,
      });
    await say('first try');
    await say('told');
    await sendToDesigner(design);
    await say('halfway');
    await say('told anew');
    await sendToDesigner(design);

    for (const { id } of (await readDesignLog(design)).handovers)
      await markDelivered(design, id, 1);
    await say('', 1);
    await sendToDesigner(design);
    const [ , ...changes ] = await printed();
    expect(changes).toEqual([
      'round 1 handed over (send to designer): 1 answer\n  decision-1@2: his own answer — x or y?\n    note, changed, before it was «told»: told anew\n    he changed or took away this note since: a later handover says how',
      'round 1 handed over (send to designer): 1 answer\n  decision-1@3: «y» — x or y?\n    note taken away: «told anew»',
    ]);
    const log = await readDesignLog(design);
    expect(
      log.threads[ 0 ]?.replies.flatMap((reply) =>
        reply.kind === 'answer' && reply.note ? [ reply.note ] : [],
      ),
    ).toEqual([ 'told', 'told anew' ]);
  });

  it('never tells words he changed before a send, nor a change he took back', async () => {
    const say = async (note: string, isReady = true) =>
      writeAnswer(design, {
        id:   'ask-1',
        isReady,
        note,
        over: note
          ? (await firstDecision())?.answer?.notes.map(({ id }) => id)
          : undefined,
        pick: null,
      });
    await say('told');
    await sendToDesigner(design);
    await say('never said');
    await say('new');
    await say('', false);
    await sendToDesigner(design);
    await say('');
    await sendToDesigner(design);
    await say('newer');
    await say('new');
    const { length } = (await readDesignLog(design)).handovers;
    await sendToDesigner(design);
    expect((await readDesignLog(design)).handovers).toHaveLength(length);
    const all = (await printed()).join('\n');
    expect(all).not.toContain('never said');
    expect(
      all.split('\n').filter((line) => line.includes('decision-1@')),
    ).toEqual([
      expect.stringContaining('decision-1@1: his own answer'),
      expect.stringContaining('decision-1@2: his own answer'),
    ]);
    expect(all).toContain('note, changed, before it was «told»: new');
  });

  it('takes changes made while it was away: over one that ended as it began too', async () => {
    const say = async (key: string, note: string, over?: string) =>
      writeAnswer(design, {
        id:      'ask-1',
        isReady: true,
        key,
        note,
        over:    over === undefined ? undefined : [ over ],
        pick:    null,
      });
    await say('one', 'told');
    await sendToDesigner(design);
    await say('two', 'told?', 'one');
    await say('three', 'told', 'two');
    await say('four', 'new', 'three');
    expect((await firstDecision())?.answer?.notes).toMatchObject([
      { text: 'new' },
    ]);
    await sendToDesigner(design);
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «told»: new',
    );
  });

  it('never tells words he changed in a later round before any send', async () => {
    const say = async (note: string, isReady = true) =>
      writeAnswer(design, {
        id:   'ask-1',
        isReady,
        note,
        over: note
          ? (await firstDecision())?.answer?.notes.map(({ id }) => id)
          : undefined,
        pick: null,
      });
    const nextRound = (round: number) =>
      writeDecisions(round, [
        decision('ask-1', 'x or y?'),
        decision('ask-2', 'and now?'),
      ]);
    await say('first try');
    nextRound(2);
    await say('told');
    await sendToDesigner(design);
    await say('second try');
    nextRound(3);
    await say('told anew');
    await say('', false);
    await sendToDesigner(design);
    await say('');
    await sendToDesigner(design);
    const all = (await printed()).join('\n');
    expect(all).not.toContain('try');
    expect(all).toContain('note: told');
    expect(all).toContain('note, changed, before it was «told»: told anew');
    expect((await firstDecision())?.answer?.notes).toMatchObject([
      { isSent: true, text: 'told anew' },
    ]);
  });

  it('still tells a change as one once a round between is cleared, or another server sent it meanwhile', async () => {
    const say = async (note: string, id = 'ask-1', isReady = true) =>
      writeAnswer(design, {
        id,
        isReady,
        note,
        over: (await readDesign(design)).decisions
          .find((one) => one.id === id)
          ?.answer?.notes.map((one) => one.id),
        pick: null,
      });
    const nextRound = (round: number) =>
      writeDecisions(round, [
        decision('ask-1', 'x or y?'),
        decision('ask-2', 'and now?'),
      ]);
    await say('one');
    await sendToDesigner(design);
    nextRound(2);
    await say('two');
    nextRound(3);
    await say('three');
    await sendToDesigner(design);
    // the file of the round between is gone
    writeFileSync(join(design, 'replies/round-2.jsonl'), '');
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «one»: three',
    );
    expect((await firstDecision())?.answer?.notes).toMatchObject([
      { text: 'three' },
    ]);

    await say('four');
    const path = join(design, 'replies/round-3.jsonl');
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replaceAll(/,"told":\[[^\]]*\]/gu, ''),
    );
    await sendToDesigner(design);
    expect((await printed()).join('\n')).toContain(
      'note, changed, before it was «three»: four',
    );
  });

  it('is not made by a note saved on leaving the line', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:   'ask-2',
      note: 'half a thou',
      pick: null,
    });
    expect(await printed()).toEqual([]);
  });
});

describe('a mark', () => {
  it('takes many, and names the ones it cannot mark', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    // a second version of it: the first one is old now
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    const { marked, refused } = await markDecisions(design, {
      as:        'seen',
      decisions: [ 'decision-1@1', 'ask-9', 'decision-2@1' ],
    });
    expect([
      marked,
      refused.map((one) => one.decision),
      (await readDesign(design)).decisions.map((one) => one.state),
    ]).toEqual([
      [ 'decision-2@1' ],
      [ 'decision-1@1', 'ask-9' ],
      [ 'answered', 'read' ],
    ]);
  });
});

describe('a pick', () => {
  it('names the same option after the designer reorders them', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    writeDecisions(1, [ decision('ask-1', 'x or y?', [ 'y', 'x' ]) ]);
    expect((await firstDecision())?.answer?.pick).toBe(1);
  });

  it('is refused when its option changed under the click', async () => {
    await expect(
      writeAnswer(design, {
        id:      'ask-1',
        isReady: true,
        note:    '',
        option:  'y',
        pick:    0,
      }),
    ).rejects.toThrow('pick again');
  });
});

describe('a reused decision id', () => {
  it('is refused by name when it kept its old round', async () => {
    await claimPush(design);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    writeDecisions(2, [{ ...decision('ask-1', 'a new question?'), round: 1 }]);
    await expect(claimPush(design)).rejects.toThrow(
      'decision-1 asks something new under an old round',
    );
  });

  it('is taken again in the round after, while it waits for its answer', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    writeDecisions(3, [{ ...decision('ask-1', 'a new question?'), round: 2 }]);
    await claimPush(design);
    expect((await readDecisions(design)).pushed).toBe(3);
  });

  it('hands over the old answer and the new one apart', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'old',
      pick:    0,
    });
    writeDecisions(2, [ decision('ask-1', 'a new question?') ]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'new',
      pick:    1,
      sendNow: true,
    });
    expect(await printed()).toEqual([
      'round 2 handed over (send to designer): 2 answers\n  decision-1@1: «x» — x or y?\n    note: old\n  decision-1@2: «y» — a new question?\n    note: new',
    ]);
  });
});

describe('what is left for the designer', () => {
  it('reads as read once printed, and is left until it is applied or taken back', async () => {
    const left = async () => {
      const log = await readDesignLog(design);
      const decisions = await readDecisions(design);

      return leftOf(log, threadsOfDecisions(decisions, log, new Set())).map(
        ({ name }) => name,
      );
    };
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    const [ handover ] = (await readDesignLog(design)).handovers;
    expect([ await left(), (await firstDecision())?.state ]).toEqual([
      [],
      'answered',
    ]);

    await markDelivered(design, handover?.id ?? '', 1);
    expect([ await left(), (await firstDecision())?.state ]).toEqual([
      [ 'decision-1@1', 'decision-2@1' ],
      'read',
    ]);

    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    await reopenDecision(design, { id: 'ask-2' });
    expect(await left()).toEqual([]);
  });
});

describe('what nobody read yet', () => {
  const tick = async (id: string, pick: number | null = 0, more = {}) =>
    writeAnswer(design, { id, isReady: true, note: '', pick, ...more });
  const stands = async () =>
    (await readDesign(design)).decisions.map(({ stand }) => stand);
  /** as `replies --new` does it: what it prints, by decision, then marked */
  const readNew = async (
    whilePrinting?: () => Promise<unknown>,
    told: string[] = [],
    only?: string,
  ) => {
    const log = await readDesignLog(design);
    const decisions = await readDecisions(design);
    const moved = await movedOnDisk(design, decisions, log);
    const news = [
      ...unreadOf(log, threadsOfDecisions(decisions, log, moved)).values(),
    ].filter(({ decision }) => only === undefined || decision === only);
    told.push(...news.map((thread) => describeThread(log, thread)));
    await whilePrinting?.();
    await markRepliesRead(design, {
      pid:     1,
      replies: news.flatMap(({ replies }) => replies.at(-1)?.id ?? []),
    });

    return news.map((thread) => thread.decision);
  };
  /** what a `wait` that starts now prints */
  const waitPrints = async () => {
    const log = await readDesignLog(design);
    const { fresh, shared } = handoversFor(
      log,
      { before: undefined, printed: new Set() },
      () => true,
    );

    return [ ...fresh, ...shared ].flatMap((one) =>
      describeHandover(log, [ one ], 'design'),
    );
  };

  it('tells of a deleted note only what the designer had read of it', async () => {
    const give = (key: string, note: string, over?: string) =>
      writeAnswer(design, {
        id:      'ask-1',
        isReady: true,
        key,
        note,
        over:    over === undefined ? undefined : [ over ],
        pick:    null,
      });
    const read = async () => {
      const told: string[] = [];
      await readNew(undefined, told);

      return told.join('\n');
    };
    const notes = async () =>
      (await firstDecision())?.answer?.notes.map(({ id, text }) => [ id, text ]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    // never read and deleted, then undone: once, in its old place
    await give('n1', 'first');
    await give('n2', 'second');
    await give('d1', '', 'n1');
    expect(await notes()).toEqual([[ 'n2', 'second' ]]);
    await give('u1', 'first', 'd1');
    expect(await notes()).toEqual([
      [ 'n1', 'first' ],
      [ 'n2', 'second' ],
    ]);
    expect((await read()).match(/first/gu)).toHaveLength(1);
    // read, deleted and undone
    await give('d2', '', 'n1');
    await give('u2', 'first', 'd2');
    expect(await read()).toBe('');
    // never read and deleted
    await give('n3', 'third');
    await give('d3', '', 'n3');
    expect(await read()).toBe('');
    // read and deleted
    await give('d4', '', 'n1');
    expect((await read()).match(/his note taken away/gu)).toHaveLength(1);
    expect(await read()).toBe('');
    // the last word it had on this, deleted and brought back after it read that
    await give('u4', 'first', 'd4');
    expect(await read()).not.toContain('changed');
    // called with nobody there, and deleted before anybody read it
    await give('n5', 'fifth');
    await sendToDesigner(design);
    await give('d5', '', 'n5');
    expect((await readDesign(design)).unsent).toEqual([]);
    expect([ ...(await waitPrints()), await read() ].join()).not.toContain(
      'fifth',
    );
    // the same, where that note was all he said, and he looks at an option since
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      key:     'n6',
      note:    'sixth',
      pick:    null,
    });
    await sendToDesigner(design);
    await writeAnswer(design, { id: 'ask-2', note: '', pick: 1 });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: false,
      note:    '',
      over:    [ 'n6' ],
      pick:    null,
    });
    expect((await waitPrints()).join()).toMatch(
      /he took its words back since$/u,
    );
    expect(await read()).toBe('');
  });

  it('is what he ticked, while he picks another and ticks it not', async () => {
    await tick('ask-1');
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 1 });
    const told: string[] = [];
    await readNew(undefined, told);
    expect([ told.join(), await stands() ]).toEqual([
      expect.stringMatching(/«x»$/u),
      [ 'changed', 'with him' ],
    ]);
    await tick('ask-1');
    await reopenDecision(design, { id: 'ask-1' });
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 1 });
    // the tick he took off is told, whatever he looks at next
    expect(await readNew()).toEqual([ 'ask-1' ]);
    expect(await readNew()).toEqual([]);
    // the same once a wake took it and no `wait` came, with another pick since, and that one untold
    await tick('ask-1');
    await readNew();
    await reopenDecision(design, { id: 'ask-1' });
    await sendToDesigner(design);
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 0 });
    const taken: string[] = [];
    expect(await readNew(undefined, taken)).toEqual([ 'ask-1' ]);
    expect(taken.join()).toMatch(/^decision-1[^\n]*\n[^\n]*reopened\n/u);
    expect([ await readNew(), await waitPrints() ]).toEqual([[], []]);
  });

  it('is printed once: with no pin not before it has one, and dropped by its round with all he said', async () => {
    await tick('ask-1');
    const at = join(design, 'screens/a.dc.html');
    const html = readFileSync(at, 'utf8');
    writeFileSync(at, '<p>no pin</p>');
    expect(await readNew()).toEqual([]);
    writeFileSync(at, html);
    expect(await readNew()).toEqual([ 'ask-1' ]);

    await writeAnswer(design, { id: 'ask-1', note: '', pick: 1 });
    pin('ask-3');
    writeDecisions(2, [ decision('ask-3', 'something new?') ]);
    const told: string[] = [];
    await readNew(undefined, told);
    expect(told.join()).toContain('«y», not ticked');
    expect(await readNew()).toEqual([]);
  });

  it('is read a decision at a time, and marked by its bare name', async () => {
    await tick('ask-1');
    await tick('ask-2', 0, { sendNow: true });
    await readNew(undefined, [], 'ask-1');
    expect(await stands()).toEqual([ 'read', 'sent' ]);
    const mark = { as: 'applied' as const, version: 'v2' };
    expect(
      await markDecisions(design, { ...mark, decisions: [ 'ask-1' ] }),
    ).toEqual({
      marked:  [ 'ask-1' ],
      refused: [],
    });
    expect(await readNew()).toEqual([ 'ask-2' ]);
    expect(await waitPrints()).toEqual([]);
  });

  it('goes with no wake when a tick comes a second time', async () => {
    await tick('ask-1', 0, { key: 'k1' });
    await readNew();
    await tick('ask-2');
    await tick('ask-1', 0, { key: 'k1' });
    expect(await waitPrints()).toEqual([]);
    // one that wakes and was read before its wake went out still wakes
    await tick('ask-1', 0, { key: 'k1', sendNow: true });
    expect((await waitPrints()).join()).toContain('decision-2@1');
  });

  it('is read once, and wakes no wait', async () => {
    await tick('ask-1');
    await tick('ask-2');
    expect(await readNew()).toEqual([ 'ask-1', 'ask-2' ]);
    expect([ await readNew(), await stands(), await waitPrints() ]).toEqual([
      [],
      [ 'read', 'read' ],
      [],
    ]);

    await tick('ask-1', 1, { sendNow: true });
    expect((await waitPrints()).join('\n')).toMatch(/decision-1@2: «y»/u);
    expect((await waitPrints()).join('\n')).not.toContain('ask-2');
  });

  const comment = async () =>
    writeDesignComments(design, 'dima', [
      {
        address: {
          alike:   1,
          around:  '',
          beside:  { tag: '', words: '' },
          isAlone: true,
          kind:    'text',
          label:   '',
          name:    'text «pinned»',
          number:  '',
          path:    { id: 'ask-1', name: '', tags: 'p', words: '' },
          place:   1,
          rival:   0,
          shared:  1,
          steps:   'p',
          text:    'pinned',
          twins:   1,
        },
        id:     'c1',
        kind:   'open',
        screen: 'a.dc.html',
        text:   'smaller',
      },
    ]);

  it('stays new when he touches it while it is printed', async () => {
    await tick('ask-1');
    await tick('ask-2');
    await readNew(() => tick('ask-1', 1));
    expect(await stands()).toEqual([ 'ready', 'read' ]);
    expect(await readNew()).toEqual([ 'ask-1' ]);
  });

  it('spends a wake nobody heard, but for one that brings a comment', async () => {
    await tick('ask-1', 0, { sendNow: true });
    expect(await readNew()).toEqual([ 'ask-1' ]);
    expect(await waitPrints()).toEqual([]);

    await comment();
    await tick('ask-2', 0, { sendNow: true });
    expect(await readNew()).toEqual([ 'ask-2' ]);
    expect(await stands()).toEqual([ 'read', 'read' ]);
    expect((await waitPrints()).join('\n')).toContain('decision-2@1');
  });

  it('spends a call with a comment in it once both its parts were read, in either order', async () => {
    const list = async () => {
      await designCommentsToAgents(design).read('designer');
      await spendCalls(design);
    };
    await comment();
    await tick('ask-1', 0, { sendNow: true });
    await list();
    expect(await waitPrints()).not.toEqual([]);
    await readNew();
    expect(await waitPrints()).toEqual([]);

    await tick('ask-2', 0, { sendNow: true });
    await readNew();
    await writeDesignComments(design, 'dima', [
      { comment: 1, id: 'c2', kind: 'reply', text: 'and lighter' },
    ]);
    await sendToDesigner(design);
    expect(await waitPrints()).toEqual([
      'round 1 handed over (send to designer): comments alone',
    ]);
    await list();
    expect(await waitPrints()).toEqual([]);
  });

  it.each([
    [ 'read before', true, false ],
    [ 'never read, so no list shows it', false, true ],
  ])(
    'keeps a call with a comment he settled with words, %s',
    async (_, isRead, isKept) => {
      const list = async () => {
        await designCommentsToAgents(design).read('designer');
        await spendCalls(design);
      };
      await comment();
      if (isRead) await list();
      await writeDesignComments(design, 'dima', [
        { comment: 1, id: 'c2', kind: 'resolve', text: 'leave it blue' },
      ]);
      await tick('ask-1', 0, { sendNow: true });
      await readNew();
      expect((await waitPrints()).join('\n')).toContain('decision-1@1');
      await list();
      expect((await waitPrints()).length > 0).toBe(isKept);
    },
  );

  it('keeps a call that tells of a comment another agent resolved', async () => {
    await comment();
    await sendToDesigner(design);
    await designCommentsToAgents(design).read('designer');
    await spendCalls(design);
    await designCommentsToAgents(design).read('clio');
    await writeDesignComments(design, 'clio', [
      { comment: 1, id: 'c2', kind: 'resolve', text: 'done' },
    ]);
    await tick('ask-1', 0, { sendNow: true });
    await readNew();
    await spendCalls(design);
    expect((await waitPrints()).join('\n')).toContain('decision-1@1');
  });

  it('is nothing while he has only changed what the designer has', async () => {
    await tick('ask-1');
    await readNew();
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 1 });
    const log = await readDesignLog(design);
    const [ thread ] = log.threads;
    expect([
      await readNew(),
      thread &&
        describeThread(log, heldOf(log, thread)).replaceAll(
          /\d\d.{14}/gu,
          'then',
        ),
    ]).toEqual([[], 'decision-1, round 1, read — x or y?\n  then  «x»' ]);
    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    expect((await firstDecision())?.applied).toEqual({ in: 'v2' });
  });

  it('is an answer he took back', async () => {
    await tick('ask-1');
    await readNew();
    await reopenDecision(design, { id: 'ask-1' });
    expect([ await readNew(), await stands() ]).toEqual([
      [ 'ask-1' ],
      [ 'with him', 'with him' ],
    ]);
  });

  it('is an answer he took back and called, with no word of what he picks since', async () => {
    await tick('ask-1');
    await readNew();
    await reopenDecision(design, { id: 'ask-1' });
    await sendToDesigner(design);
    await writeAnswer(design, { id: 'ask-1', note: 'smaller', pick: 1 });
    const told: string[] = [];
    expect(await readNew(undefined, told)).toEqual([ 'ask-1' ]);
    expect(told.join('\n')).toContain('reopened');
    expect(told.join('\n')).not.toMatch(/«y»|smaller/u);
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
    await writeAnswer(design, save);
    await writeAnswer(design, save);
    expect((await firstDecision())?.answer?.notes).toHaveLength(1);
  });

  it('takes a press heard before no second time, and ends the handover it was cut from', async () => {
    const tick = { id: 'ask-1', isReady: true, key: 'k1', note: '', pick: 0 };
    await writeAnswer(design, tick);
    await writeAnswer(design, { id: 'ask-1', key: 'k2', note: '', pick: 1 });
    // newer words stand
    await writeAnswer(design, tick);
    expect((await firstDecision())?.answer?.picked).toBe('y');

    const last = { ...tick, id: 'ask-2', key: 'k4', sendNow: true };
    await writeAnswer(design, { ...tick, key: 'k3' });
    await writeAnswer(design, last);
    const path = join(design, 'replies/round-1.jsonl');
    const lines = readFileSync(path, 'utf8').trim().split('\n');
    // killed after the tick's line, before the handover's
    writeFileSync(path, `${ lines.slice(0, -1).join('\n') }\n`);
    expect(await printed()).toEqual([]);
    await writeAnswer(design, last);
    await writeAnswer(design, last);
    expect(await printed()).toHaveLength(1);

    await reopenDecision(design, { id: 'ask-1', key: 'k5' });
    await reopenDecision(design, { id: 'ask-1', key: 'k5' });
    await sendToDesigner(design, 'k6');
    await sendToDesigner(design, 'k6');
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
    await writeAnswer(design, press);
    writeDecisions(1, [ decision('ask-1', 'x or y?', [ 'x, but smaller', 'y' ]) ]);
    pin();
    await expect(writeAnswer(design, press)).resolves.toBeUndefined();

    pin('ask-1');
    const unpick = { id: 'ask-1', key: 'unpicked', note: '', pick: 'none' };
    await writeAnswer(design, answerBody.parse(unpick));
    pin();
    await expect(
      writeAnswer(design, answerBody.parse(unpick)),
    ).resolves.toBeUndefined();
  });

  it('asks again before it changes an answer that was applied since he looked', async () => {
    const pick = { id: 'ask-1', isReady: true, note: '', pick: 0 };
    await writeAnswer(design, pick);
    await sendToDesigner(design);
    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    await expect(
      writeAnswer(design, { ...pick, pick: 1, sawApplied: '' }),
    ).rejects.toThrow('applied in v2 since');
    await writeAnswer(design, { ...pick, pick: 1, sawApplied: 'v2' });
    expect((await firstDecision())?.answer?.picked).toBe('y');
  });

  it('reads what two servers wrote twice as said once', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'once',
      pick:    0,
    });
    await sendToDesigner(design);
    const path = join(design, 'replies/round-1.jsonl');
    const [ reply, sent ] = readFileSync(path, 'utf8').trim().split('\n');
    appendFileSync(path, `${ reply }\n${ sent?.replace('"id":"', '"id":"2') }\n`);
    expect([
      (await printed()).length,
      (await firstDecision())?.answer?.notes.length,
    ]).toEqual([ 1, 1 ]);
  });

  it('loses only the line a crash cut short', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'before',
      pick:    null,
    });
    appendFileSync(join(design, 'replies/round-1.jsonl'), '{"kind":"answ');
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'after',
      pick:    null,
    });
    const notes = (await firstDecision())?.answer?.notes ?? [];
    expect(notes.map((note) => note.text)).toEqual([ 'before', 'after' ]);
    expect((await readDesign(design)).brokenReplies).toEqual([
      'round-1.jsonl line 2',
    ]);
  });

  it('keeps every line when two writers add at once', async () => {
    const line = (id: string) => ({
      decision: 'ask-1',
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
        appendLog(design, 1, [ line(`line-${ index }`) ]),
      ),
    );
    expect((await readDesignLog(design)).threads[ 0 ]?.replies).toHaveLength(40);
  });
});

describe('clearing', () => {
  /** round 1 answered and handed over, round 2 asked; the bin is a plain delete here */
  const finishRound = async () => {
    await claimPush(design);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    0,
      sendNow: true,
    });
    const file = JSON.parse(
      readFileSync(join(design, 'decisions.json'), 'utf8'),
    );
    pin('ask-1', 'ask-2', 'ask-3');
    writeDecisions(2, [ ...file.decisions, decision('ask-3', 'something new?') ]);
  };
  const clear = () =>
    clearRounds(design, async (paths) => {
      for (const path of paths) rmSync(path);
    });
  const states = async () =>
    (await readDesign(design)).decisions.map((one) => one.state);

  it('refuses a round no wait has printed', async () => {
    await finishRound();
    expect(await clear()).toEqual({
      cleared: [],
      kept:    [{ round: 1, why: 'it holds a handover no wait has printed' }],
    });
  });

  it('leaves the old decisions closed and the new one open', async () => {
    await finishRound();
    const [ handover ] = (await readDesignLog(design)).handovers;
    await markDelivered(design, handover?.id ?? '', process.pid);
    await clear();
    expect(await states()).toEqual([ 'cleared', 'cleared', 'open' ]);
  });

  it('takes a pick off a decision opened again whose round is gone, with no tick on nothing', async () => {
    await finishRound();
    await reopenDecision(design, { id: 'ask-1' });
    rmSync(join(design, 'replies/round-1.jsonl'));

    for (const pick of [ 1, 'none' ] as const)
      await writeAnswer(design, { id: 'ask-1', note: '', pick });

    expect(await firstDecision()).toMatchObject({ stand: 'taken back' });
  });

  it('keeps a round whose decision is open and holds his notes', async () => {
    await claimPush(design);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'thinking about it',
      pick:    null,
    });
    await sendToDesigner(design);
    await reopenDecision(design, { id: 'ask-1' });
    await sendToDesigner(design);

    for (const { id } of (await readDesignLog(design)).handovers)
      await markDelivered(design, id, process.pid);

    const file = JSON.parse(
      readFileSync(join(design, 'decisions.json'), 'utf8'),
    );
    writeDecisions(2, file.decisions);
    expect((await clear()).kept).toEqual([
      { round: 1, why: "decision-1 is still open and holds dima's replies" },
    ]);
  });

  it('never renumbers the versions the designer was given', async () => {
    await finishRound();
    const [ first ] = (await readDesignLog(design)).handovers;
    const old = await printed();
    writeDecisions(2, [ decision('ask-1', 'a new question?') ]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
      sendNow: true,
    });
    await markDelivered(design, first?.id ?? '', process.pid);
    expect((await clear()).cleared).toEqual([ 1 ]);
    expect([ old[ 0 ], (await printed())[ 0 ] ]).toEqual([
      expect.stringContaining('decision-1@1: «x»'),
      expect.stringContaining('decision-1@2: «y»'),
    ]);
  });

  it('keeps the round an answer ticked again still leans on', async () => {
    await finishRound();
    const [ handover ] = (await readDesignLog(design)).handovers;
    await markDelivered(design, handover?.id ?? '', process.pid);
    const tick = { id: 'ask-1', isReady: true, note: '', pick: null };
    await writeAnswer(design, { ...tick, isReady: false });
    await writeAnswer(design, tick);
    await clear();
    expect((await readDesign(design)).unsent).toEqual([]);
  });

  it('keeps a round with a line it cannot read', async () => {
    await finishRound();
    const [ handover ] = (await readDesignLog(design)).handovers;
    await markDelivered(design, handover?.id ?? '', process.pid);
    appendFileSync(join(design, 'replies/round-1.jsonl'), '{"kind":"answer"\n');
    expect((await clear()).kept).toMatchObject([
      { round: 1, why: expect.stringContaining('cannot be read') },
    ]);
  });

  it('never takes a round it cannot open for an empty one', async () => {
    await finishRound();
    rmSync(join(design, 'replies/round-1.jsonl'));
    mkdirSync(join(design, 'replies/round-1.jsonl'));
    await expect(readDesignLog(design)).rejects.toThrow('EISDIR');
  });

  it('leaves a decision nobody answered open', async () => {
    await claimPush(design);
    const file = JSON.parse(
      readFileSync(join(design, 'decisions.json'), 'utf8'),
    );
    writeDecisions(2, file.decisions);
    await clear();
    expect(await states()).toEqual([ 'open', 'open' ]);
  });
});

describe('two waits at once', () => {
  const handOver = async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    const [ handover ] = (await readDesignLog(design)).handovers;
    await markDelivered(design, handover?.id ?? '', process.pid);

    return handover;
  };

  it('both print a handover, whoever marks it first', async () => {
    const { before } = handoversFor(
      await readDesignLog(design),
      { before: undefined, printed: new Set() },
      () => true,
    );
    const handover = await handOver();
    const { shared } = handoversFor(
      await readDesignLog(design),
      { before, printed: new Set() },
      () => true,
    );
    expect(shared).toEqual([ handover ]);
  });

  it('say again what a forgotten one took before the new one came', async () => {
    const handover = await handOver();
    const { taken } = handoversFor(
      await readDesignLog(design),
      { before: undefined, printed: new Set() },
      ({ pid }) => pid === process.pid,
    );
    expect(taken).toEqual([ handover ]);
  });
});
