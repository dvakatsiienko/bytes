import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { promisify } from 'node:util';

import {
  answerBody,
  deliveredBody,
  markBody,
  reopenBody,
} from '../../wire/index.ts';
import {
  claimPush,
  clearRounds,
  InputError,
  markAsks,
  markDelivered,
  readJob,
  reopenAsk,
  sendToDesigner,
  takeInOld,
  writeAnswer,
} from '../store/index.ts';
import { streamChanges } from './jobs.ts';
import type { OpenJob } from './jobs.ts';
import { readBody, send } from './respond.ts';

/** what can be asked of one job; `call` is what follows its name in the path */
export const routeJob = async (
  job: OpenJob,
  call: string,
  req: IncomingMessage,
  res: ServerResponse,
) => {
  switch (`${ req.method } ${ call }`) {
    case 'GET ':
      await takeInOld(job.dir);

      return send(res, 200, await readJob(job.dir));
    case 'GET events':
      return streamChanges(job, res);
    case 'POST answer': {
      const body = answerBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('an answer is {id, pick, note}');
      const { length } = body.data.note;
      if (length > NOTE_LIMIT)
        throw new InputError(
          `a note holds up to ${ NOTE_LIMIT } characters, this one has ${ length }`,
        );
      await writeAnswer(job.dir, body.data);

      return send(res, 200, { ok: true });
    }
    case 'POST send':
      await sendToDesigner(job.dir);

      return send(res, 200, { ok: true });
    case 'POST reopen': {
      const body = reopenBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a reopen is {id}');
      await reopenAsk(job.dir, body.data.id);

      return send(res, 200, { ok: true });
    }
    case 'POST round':
      await claimPush(job.dir);

      return send(res, 200, { ok: true });
    case 'POST delivered': {
      const body = deliveredBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a delivery is {sent, pid}');
      await markDelivered(job.dir, body.data.sent, body.data.pid);

      return send(res, 200, { ok: true });
    }
    case 'POST mark': {
      const body = markBody.safeParse(await readBody(req));
      if (!body.success)
        throw new InputError(
          'a mark is {asks, as, and a version for «applied»}',
        );

      return send(res, 200, await markAsks(job.dir, body.data));
    }
    case 'POST clear':
      return send(
        res,
        200,
        await clearRounds(job.dir, async (paths) => {
          await promisify(execFile)('trash', paths);
        }),
      );
    default:
      return send(res, 404, { error: `a job has no ${ req.method } ${ call }` });
  }
};

/** far above any typed note; it stops a pasted file */
const NOTE_LIMIT = 20_000;
