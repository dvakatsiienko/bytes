import { useEffect, useEffectEvent, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/api.ts';

// the week, asked on load and again each time a read ends; never on a timer
export const useStats = (isSpeaking: boolean) => {
  const stats = useQuery({
    queryFn: api.stats,
    queryKey: ['stats'],
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const ask = useEffectEvent(() => void stats.refetch());
  const wasSpeaking = useRef(isSpeaking);
  useEffect(() => {
    if (wasSpeaking.current && !isSpeaking) ask();
    wasSpeaking.current = isSpeaking;
  }, [isSpeaking]);
  return stats.data;
};
