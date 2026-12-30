import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { promisify } from 'node:util';

import {
  answerBody,
  claimBody,
  commentsBody,
  deliveredBody,
  DESIGNER,
  handedOverBody,
  markBody,
  readCommentsBody,
  reopenBody,
  repliesReadBody,
  sendBody,
} from '../../wire/index.ts';
import {
  claimPush,
  clearRounds,
  designCommentsToAgents,
  InputError,
  markDecisions,
  markDelivered,
  markRepliesRead,
  readDesignAfterWrites,
  readHandedOver,
  reopenDecision,
  sendToDesigner,
  spendCalls,
  writeAnswer,
  writeDesignComments,
} from '../store/index.ts';
import type { OpenDesign } from './designs.ts';
import { asked, readBody, send } from './respond.ts';

/** what can be asked of one design; `files` is where its screens are served, `call` what follows its name in the path */
export const routeDesign = async (
  design: OpenDesign,
  files: () => string,
  call: string,
  req: IncomingMessage,
  res: ServerResponse,
) => {
  switch (`${ req.method } ${ call }`) {
    case 'GET ':
      return send(res, 200, {
        ...(await readDesignAfterWrites(design.dir)),
        screenFiles: files(),
        listens:     design.listens(),
      });
    case 'POST answer': {
      const body = answerBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('an answer is {id, pick, note}');
      const { length } = body.data.note;
      if (length > NOTE_LIMIT)
        throw new InputError(
          `a note holds up to ${ NOTE_LIMIT } characters, this one has ${ length }`,
        );
      await writeAnswer(design.dir, body.data);

      return send(res, 200, { ok: true });
    }
    case 'POST send': {
      const { key } = asked(sendBody, await readBody(req));
      await sendToDesigner(design.dir, key);

      return send(res, 200, { ok: true });
    }
    case 'POST reopen': {
      const body = reopenBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a reopen is {id}');
      await reopenDecision(design.dir, body.data);

      return send(res, 200, { ok: true });
    }
    case 'POST round':
      return send(res, 200, await claimPush(design.dir));
    case 'POST delivered': {
      const body = deliveredBody.safeParse(await readBody(req));
      if (!body.success) throw new InputError('a delivery is {sent, pid}');
      await markDelivered(design.dir, body.data.sent, body.data.pid);

      return send(res, 200, { ok: true });
    }
    case 'POST replies/read': {
      const body = asked(repliesReadBody, await readBody(req));
      await markRepliesRead(design.dir, body);

      return send(res, 200, { ok: true });
    }
    case 'POST printing': {
      const { pid, sent } = asked(deliveredBody, await readBody(req));
      await markDelivered(design.dir, sent, pid, 'printing');

      return send(res, 200, { ok: true });
    }
    case 'POST mark': {
      const body = markBody.safeParse(await readBody(req));
      if (!body.success)
        throw new InputError(
          'a mark is {decisions, as, and a version for «applied»}',
        );

      return send(res, 200, await markDecisions(design.dir, body.data));
    }
    case 'POST comments': {
      const { by, writes } = asked(commentsBody, await readBody(req));

      return send(res, 200, await writeDesignComments(design.dir, by, writes));
    }
    case 'POST comments/claim': {
      const { by } = asked(claimBody, await readBody(req));

      const read = await designCommentsToAgents(design.dir).claim(by);
      if (by === DESIGNER) await spendCalls(design.dir);

      return send(res, 200, read);
    }
    case 'POST comments/read': {
      const { by, comments } = asked(readCommentsBody, await readBody(req));

      const read = await designCommentsToAgents(design.dir).read(by, comments);
      if (by === DESIGNER) await spendCalls(design.dir);

      return send(res, 200, read);
    }
    case 'POST comments/handed-over': {
      const { handover, isAgain } = asked(handedOverBody, await readBody(req));

      return send(
        res,
        200,
        await readHandedOver(design.dir, handover, isAgain),
      );
    }
    case 'POST clear':
      return send(
        res,
        200,
        await clearRounds(design.dir, async (paths) => {
          await promisify(execFile)('trash', paths);
        }),
      );
    default:
      return send(res, 404, { error: `a design has no ${ req.method } ${ call }` });
  }
};

/** far above any typed note; it stops a pasted file */
const NOTE_LIMIT = 20_000;
