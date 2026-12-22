import { useEffect, useState } from 'react';
import { Slider } from '@ui/kit/components/slider';

import type { Limit } from '@/limits.ts';

// a setting's slider. while the thumb is held it follows the pointer in steps too small to see and the setting moves in
// its own; let go, the thumb rests on the setting
export const SettingSlider = (props: SettingSliderProps) => {
  // where the held thumb is, nothing while no pointer holds it
  const [ held, setHeld ] = useState<number>();
  const isHeld = held !== undefined;

  useEffect(() => {
    if (!isHeld) return;
    const letGo = new AbortController();
    const handleEnd = () => setHeld(undefined);
    window.addEventListener('pointerup', handleEnd, letGo);
    window.addEventListener('pointercancel', handleEnd, letGo);
    // a menu opened over a press swallows its release: the next move with no button down is the end of it
    window.addEventListener(
      'pointermove',
      (event) => {
        if (event.buttons === 0) handleEnd();
      },
      letGo,
    );

    return () => letGo.abort();
  }, [ isHeld ]);

  const handleChange = (value: number, isPointer: boolean) => {
    if (isPointer) setHeld(value);
    const { minimum } = props.limit;
    const steps = Math.round((value - minimum) / props.step);
    const setting = Number((minimum + steps * props.step).toFixed(2));
    if (setting !== props.value) props.onChange(setting);
  };

  return (
    <Slider
      aria-label = { `${ props.name } slider` }
      className = { `flex h-6 min-w-0 items-center ${ props.className } ${ isHeld ? 'cursor-grabbing **:cursor-grabbing' : '' }` }
      max = { props.limit.maximum }
      min = { props.limit.minimum }
      step = { isHeld ? props.step / 100 : props.step }
      value = { held ?? props.value }
      // on the way down, so a press on the track moves the thumb after it is held
      onPointerDownCapture = { (event) => {
        const isOnControl = event.target !== event.currentTarget;
        if (event.button === 0 && isOnControl) setHeld(props.value);
      } }
      onValueChange = { (value, details) =>
        handleChange(
          value as number,
          details.reason === 'drag' || details.reason === 'track-press',
        )
      }
    />
  );
};

interface SettingSliderProps {
  className: string;
  limit:     Limit;
  name:      string;
  onChange:  (value: number) => void;
  step:      number;
  value:     number;
}
