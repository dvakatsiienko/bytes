import { useRef, useState } from 'react';
import { NumberField } from '@ui/kit/components/number-field';
import { Slider } from '@ui/kit/components/slider';

import { Info } from '@/components/Info.tsx';

import type { Limit } from '@/limits.ts';

// a millisecond setting: a slider to feel it out, a number box to type it exactly; both edit the same value
export const MsSetting = (props: MsSettingProps) => {
  return (
    <div className='flex items-center gap-2 text-sm text-muted-foreground'>
      <span className='flex items-center gap-1 whitespace-nowrap'>
        {props.label}
        <Info below text={props.info} />
      </span>
      <Slider
        aria-label={`${props.label} slider`}
        className='h-6 w-28 min-w-0 lg:w-32 xl:w-40'
        max={props.limit.maximum}
        min={props.limit.minimum}
        onValueChange={(value) => props.onChange(value as number)}
        step={1}
        value={props.value}
      />
      <RangeBox {...props} label={`${props.label} in ms`} />
      <span>ms</span>
    </div>
  );
};

// a half-typed or cleared box holds its text while the caret is in it, and the setting keeps its last good value: a
// number out of range is never clamped into it (9 on the way to 900, a slip to 90000), it is refused and the box says
// its range while it holds it. the numbers passed on the way count for nothing then: the setting goes back to what it
// held when the caret came in, so «2.» on the way to 5.2 is never saved. an edited box is ringed and says what it was
export const RangeBox = (props: RangeBoxProps) => {
  const [isOut, setIsOut] = useState(false);
  const atFocus = useRef(props.value);
  const decimals = props.decimals ?? 0;
  const isEdited = props.was !== undefined && props.was !== props.value;

  return (
    <>
      <NumberField
        aria-label={props.label}
        // the range is the box's to tell, never the field's to clamp into
        aria-valuemax={props.limit.maximum}
        aria-valuemin={props.limit.minimum}
        className={`${props.className ?? 'w-16'} h-8 shrink-0 text-right font-sans text-sm text-foreground ${boxRing(isOut, isEdited)}`}
        // set only while out of range: the field marks a half-typed number invalid on its own
        {...(isOut ? { 'aria-invalid': true } : {})}
        onBlur={() => setIsOut(false)}
        onFocus={() => {
          atFocus.current = props.value;
        }}
        // escape puts the last good value back, and enter refuses what is out: either way the box holds a good one
        onKeyUp={(event) => {
          if (event.key === 'Escape' || event.key === 'Enter') setIsOut(false);
        }}
        onValueChange={(value) => {
          // the daemon holds whole milliseconds, a speed to two places; the field keeps whatever was typed
          const kept = Number(value.toFixed(decimals));
          const isIn =
            kept >= props.limit.minimum && kept <= props.limit.maximum;
          setIsOut(!isIn);
          if (isIn) props.onChange(kept);
          else if (props.value !== atFocus.current)
            props.onChange(atFocus.current);
        }}
        step={props.step ?? 1}
        value={props.value}
      />
      {isOut && (
        <span className='shrink-0 whitespace-nowrap text-xs font-semibold text-destructive tabular-nums'>
          {props.limit.minimum}–{props.limit.maximum}
        </span>
      )}
      {!isOut && isEdited && (
        <span className='shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums'>
          was {props.was?.toFixed(decimals)}
        </span>
      )}
    </>
  );
};

/* Styles */
const boxRing = (isOut: boolean, isEdited: boolean) => {
  if (isOut)
    return 'border-destructive ring-1 ring-destructive focus-visible:border-destructive focus-visible:ring-destructive/40';
  return isEdited ? 'border-primary ring-1 ring-primary' : '';
};

/* Types */
interface RangeBoxProps {
  className?: string;
  decimals?: number;
  label: string;
  limit: Limit;
  onChange: (value: number) => void;
  step?: number;
  value: number;
  // the saved value; a box whose value differs is an edit
  was?: number;
}

interface MsSettingProps extends RangeBoxProps {
  info: string;
}
