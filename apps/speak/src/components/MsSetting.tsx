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
      <MsBox {...props} label={`${props.label} in ms`} />
      <span>ms</span>
    </div>
  );
};

// a half-typed or cleared box holds its text while the caret is in it, and the setting keeps its last good value: a
// number out of range is never clamped into it (9 on the way to 900, a slip to 90000), it is refused
export const MsBox = (props: MsBoxProps) => {
  return (
    <NumberField
      aria-label={props.label}
      // the range is the box's to tell, never the field's to clamp into
      aria-valuemax={props.limit.maximum}
      aria-valuemin={props.limit.minimum}
      className={`${props.className ?? 'w-16'} h-8 text-right text-sm text-foreground`}
      onValueChange={(value) => {
        // the daemon holds whole milliseconds; the field keeps a typed fraction
        const whole = Math.round(value);
        if (whole >= props.limit.minimum && whole <= props.limit.maximum)
          props.onChange(whole);
      }}
      step={props.step ?? 1}
      value={props.value}
    />
  );
};

/* Types */
interface MsBoxProps {
  className?: string;
  label: string;
  limit: Limit;
  onChange: (value: number) => void;
  step?: number;
  value: number;
}

interface MsSettingProps extends MsBoxProps {
  info: string;
}
