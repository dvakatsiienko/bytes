import type { IncomingMessage, ServerResponse } from 'node:http';

import { answerBody, reopenBody } from '../../wire/index.ts';
import {
  InputError,
  readJob,
  reopenAsk,
  sendToDesigner,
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
    default:
      return send(res, 404, { error: `a job has no ${ req.method } ${ call }` });
  }
};

/** far above any typed note; it stops a pasted file */
const NOTE_LIMIT = 20_000;
