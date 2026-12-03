import { useEffect, useEffectEvent, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

import { type Status, api } from '@/api.ts';

// the week, asked on load, when the tab comes back and each time a read ends; never on a timer
export const useStats = (status: Status) => {
  const stats = useQuery({
    queryFn: api.stats,
    queryKey: ['stats'],
    // the status poll sleeps with a hidden tab, so a read heard meanwhile shows on its return; «always», since the\n    // week never goes stale on its own
    refetchOnWindowFocus: 'always',
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const ask = useEffectEvent(() => void stats.refetch());
  const was = useRef({ read: status.read, speaking: status.speaking === true });
  const isSpeaking = status.speaking === true;
  useEffect(() => {
    // a read that ended between two polls shows only as a newer read number
    const isNewRead =
      status.read !== undefined &&
      was.current.read !== undefined &&
      status.read !== was.current.read;
    if ((was.current.speaking && !isSpeaking) || isNewRead) ask();
    was.current = {
      read: status.read ?? was.current.read,
      speaking: isSpeaking,
    };
  }, [isSpeaking, status.read]);
  return stats.data;
};
