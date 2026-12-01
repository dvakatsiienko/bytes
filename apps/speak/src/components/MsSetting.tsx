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
// number out of range is never clamped into it (9 on the way to 900, a slip to 90000), it is refused
export const RangeBox = (props: RangeBoxProps) => {
  return (
    <NumberField
      aria-label={props.label}
      // the range is the box's to tell, never the field's to clamp into
      aria-valuemax={props.limit.maximum}
      aria-valuemin={props.limit.minimum}
      className={`${props.className ?? 'w-16'} h-8 text-right font-sans text-sm text-foreground`}
      onValueChange={(value) => {
        // the daemon holds whole milliseconds, a speed to two places; the field keeps whatever was typed
        const kept = Number(value.toFixed(props.decimals ?? 0));
        if (kept >= props.limit.minimum && kept <= props.limit.maximum)
          props.onChange(kept);
      }}
      step={props.step ?? 1}
      value={props.value}
    />
  );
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
}

interface MsSettingProps extends RangeBoxProps {
  info: string;
}
