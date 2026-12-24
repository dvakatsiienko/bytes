import { useState } from 'react';

import type { JobView } from '../../wire/index.ts';
import { jobPath } from '../../wire/index.ts';
import type { Away } from '@/asks/away.ts';
import { awayAfter, isSettled } from '@/asks/away.ts';
import { draftKey, isUnticked, useDrafts } from '@/asks/drafts.ts';
import { navigate } from '@/nav';
import { createRemembered } from '@/remembered';

/** held above the list, which goes with its tab and with the panel */
export const useSettled = (
  job: JobView,
  openAsk: string | undefined,
): SettledAsks => {
  const drafts = useDrafts();
  const isShown = switches.useText(job.name) === SHOWN;
  const settled = new Set(
    job.asks
      .filter(
        (ask) =>
          isSettled(ask, job.comments, job.round) &&
          !isUnticked(ask, drafts[ draftKey(job.name, ask) ]),
      )
      .map(({ id }) => id),
  );
  const [ away, setAway ] = useState<Away>({
    hasLine: settled.size > 0,
    ids:     settled,
    isShown,
    round:   job.round,
  });
  const next = awayAfter(away, { isShown, round: job.round, settled });
  if (
    next.isShown !== away.isShown ||
    next.round !== away.round ||
    next.ids.size !== away.ids.size ||
    [ ...next.ids ].some((id) => !away.ids.has(id))
  )
    setAway(next);

  return {
    count:   settled.size,
    hasLine: next.hasLine,
    hidden:  isShown ? NONE : next.ids,
    isShown,
    toggle:  () => {
      const isOff = switches.read(job.name) === SHOWN;
      switches.remember(job.name, isOff ? HIDDEN : SHOWN);
      // it would stand alone in the list he just made short
      if (isOff && openAsk !== undefined && settled.has(openAsk))
        navigate(jobPath(job.name));
    },
  };
};

const switches = createRemembered('vellum-settled');
const SHOWN = 'shown';
const HIDDEN = 'hidden';
const NONE: ReadonlySet<string> = new Set();

export interface SettledAsks {
  /** the ones he sent since he came too, which stand in the list until his next «hide» */
  count:   number;
  /** the line with the switch; with nothing settled as he came there is none */
  hasLine: boolean;
  /** not in the list, unless he opens one */
  hidden:  ReadonlySet<string>;
  isShown: boolean;
  toggle:  () => void;
}
