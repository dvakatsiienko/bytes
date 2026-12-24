'use client';

import type { ComponentProps } from 'react';
import { useRef } from 'react';

import { move, SETTLE } from '@/lib/move';

/** a knob in its groove; what stands on the knob rides with it */
export const Switch = (props: SwitchProps) => {
  const { children, isOn, onFlip, ...rest } = props;
  const knobRef = useRef<HTMLSpanElement>(null);

  const handleClick = () => {
    onFlip();
    // css has the knob at its new end by the next frame: it starts from the old one. `translate` leaves the press its `transform`
    void move(
      knobRef.current,
      { translate: [ isOn ? '20px' : '-20px', '0px' ] },
      { duration: 160, ease: SETTLE },
    );
  };

  return (
    <button
      { ...rest }
      aria-checked = { isOn }
      className = 'part-switch'
      role = 'switch'
      type = 'button'
      onClick = { handleClick }>
      <span ref = { knobRef } aria-hidden className = 'part-knob'>
        { children }
      </span>
    </button>
  );
};

interface SwitchProps extends ComponentProps<'button'> {
  'data-look'?: 'theme';
  isOn:         boolean;
  onFlip:       () => void;
}
