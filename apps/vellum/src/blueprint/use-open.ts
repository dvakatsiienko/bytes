import { useEffect, useEffectEvent, useMemo, useState } from 'react';

import type { Hold } from '../../layout/index.ts';
import type { BlueprintSpot } from '../../wire/index.ts';
import { isLevel } from '../../wire/index.ts';
import {
  keepOpenLevels,
  openLevelsNow,
  useOpenLevels,
} from '@/blueprint/open-levels.ts';
import { chainOf, neededFor, staysOpen } from '@/blueprint/place.ts';
import type { Parts } from '@/blueprint/place.ts';
import { isByLink, isSeenBefore } from '@/nav';

/** the levels that are open, one in the other: the one he opened last, but first the one round what the path leads to, and before that the one he writes in */
export const useOpen = ({
  drawing,
  file,
  isComment,
  name,
  only,
  target,
  written,
}: Given) => {
  const stored = useOpenLevels(name, drawing);
  const needed = neededFor(file, target, isByLink()).join(' ');
  const leadsTo = JSON.stringify(target) ?? '';
  const [ kept, setKept ] = useState(
    isSeenBefore() ? { leadsTo, needed } : undefined,
  );
  /** the path leads elsewhere; what a step back or an agent does to that very part closes no level */
  const isLed = isComment || kept?.leadsTo !== leadsTo;
  /** what the path needed is stored by now: from then on it is open or closed as his other tabs say, but never over a comment */
  const isKept = !isLed && kept?.needed === needed;
  /** he works in one, and what he had picked is away in another now */
  const isAway = !isLed && stored.some((id) => isLevel(file.get(id)));
  const openIds = (
    only ??
    chainOf(file, [
      // what the path leads to is not left lying under one; one that another tab opens since is open here too
      ...stored.filter((id) => !isLed || staysOpen(file, id, target)),
      ...(isKept || isAway ? [] : needed.split(' ')),
      // never closed over a line he writes
      ...written.flatMap((spot) => neededFor(file, spot, false)),
    ])
  )
    .filter(Boolean)
    .join(' ');
  const open = useMemo(
    // one that is gone, or is a level no more, is not open
    () => new Set(openIds.split(' ').filter((id) => isLevel(file.get(id)))),
    [ file, openIds ],
  );
  /** how all of it stood aside for the open levels when he put a part somewhere: nothing else moves for that */
  const [ still, setStill ] = useState<{ hold: Hold; openIds: string }>();
  // it lasts until a level opens or closes, and the same ones open again are no reason to have it back
  if (still && still.openIds !== openIds) setStill(undefined);

  const keepNeeded = useEffectEvent(() => {
    if (isKept) return;
    if (!only && target && openLevelsNow(name, drawing).join(' ') !== openIds)
      keepOpenLevels(name, drawing, openIds.split(' ').filter(Boolean));
    setKept({ leadsTo, needed });
  });
  useEffect(() => keepNeeded(), [ leadsTo, needed ]);

  return {
    hold:      still?.openIds === openIds ? still.hold : undefined,
    /** with none open nothing stands aside */
    holdStill: (hold: Hold) => {
      if (openIds) setStill({ hold, openIds });
    },
    open,
    openIds,
  };
};

/** a level opens or closes: its ground turns and what it holds fades in for a moment (`theme.css`) */
export const fadeIn = (desk: HTMLElement | null, how: 'closes' | 'opens') => {
  if (!desk) return;
  clearTimeout(fading);
  desk.dataset.opens = how;
  fading = setTimeout(() => delete desk.dataset.opens, 250);
};
let fading: ReturnType<typeof setTimeout> | undefined;

interface Given {
  drawing:   number;
  file:      Parts;
  /** the target is what a comment that is open is about */
  isComment: boolean;
  name:      string;
  /** a picture has these open, whatever he has */
  only:      readonly string[] | undefined;
  /** what the path leads to */
  target:    BlueprintSpot | undefined;
  /** what he writes on */
  written:   readonly (BlueprintSpot | undefined)[];
}
