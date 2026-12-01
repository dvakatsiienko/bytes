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

// a half-typed or cleared box holds its text while the caret is in it; an edit that ends unreadable takes the last good value back
export const MsBox = (props: MsBoxProps) => {
  return (
    <NumberField
      aria-label={props.label}
      className={`${props.className ?? 'w-16'} h-8 text-right text-sm text-foreground`}
      max={props.limit.maximum}
      min={props.limit.minimum}
      // the daemon holds whole milliseconds; the field keeps a typed fraction
      onValueChange={(value) => props.onChange(Math.round(value))}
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
