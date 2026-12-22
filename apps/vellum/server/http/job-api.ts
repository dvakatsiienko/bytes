import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { promisify } from 'node:util';
import type { z } from 'zod';

import {
  answerBody,
  claimBody,
  commentsBody,
  deliveredBody,
  handedOverBody,
  markBody,
  readCommentsBody,
  reopenBody,
  sendBody,
} from '../../wire/index.ts';
import {
  claimJobComments,
  claimPush,
  clearRounds,
  InputError,
  markAsks,
  markDelivered,
  readHandedOver,
  readJob,
  readJobComments,
  reopenAsk,
  sendToDesigner,
  takeInOld,
  writeAnswer,
  writeJobComments,
} from '../store/index.ts';
import type { OpenJob } from './jobs.ts';
import { errorText, readBody, send } from './respond.ts';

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

      return send(res, 200, {
        ...(await readJob(job.dir)),
        listens: job.listens(),
      });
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
    case 'POST send': {
      const { key } = asked(sendBody, await readBody(req));
      await sendToDesigner(job.dir, key);

      return send(res, 200, { ok: true });
    }
    case 'POST reopen': {
      const body = reopenBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a reopen is {id}');
      await reopenAsk(job.dir, body.data);

      return send(res, 200, { ok: true });
    }
    case 'POST round':
      return send(res, 200, await claimPush(job.dir));
    case 'POST delivered': {
      const body = deliveredBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a delivery is {sent, pid}');
      await markDelivered(job.dir, body.data.sent, body.data.pid);

      return send(res, 200, { ok: true });
    }
    case 'POST printing': {
      const { pid, sent } = asked(deliveredBody, await readBody(req));
      await markDelivered(job.dir, sent, pid, 'printing');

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
    case 'POST comments': {
      const { by, writes } = asked(commentsBody, await readBody(req));

      return send(res, 200, await writeJobComments(job.dir, by, writes));
    }
    case 'POST comments/claim': {
      const { by } = asked(claimBody, await readBody(req));

      return send(res, 200, await claimJobComments(job.dir, by));
    }
    case 'POST comments/read': {
      const { by, comments } = asked(readCommentsBody, await readBody(req));

      return send(res, 200, await readJobComments(job.dir, by, comments));
    }
    case 'POST comments/handed-over': {
      const { handover, isAgain } = asked(handedOverBody, await readBody(req));

      return send(res, 200, await readHandedOver(job.dir, handover, isAgain));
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

/** the body as its shape says, or what is wrong with it */
const asked = <Body>(shape: z.ZodType<Body>, body: unknown): Body => {
  const { data, error } = shape.safeParse(body);
  if (error) throw new InputError(errorText(error));

  return data;
};

/** far above any typed note; it stops a pasted file */
const NOTE_LIMIT = 20_000;
