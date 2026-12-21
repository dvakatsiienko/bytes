import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { NumberField } from '@ui/kit/components/number-field';
import { Slider } from '@ui/kit/components/slider';

import { Info } from '@/components/Info.tsx';

import type { Limit } from '@/limits.ts';

// a millisecond setting: a slider to feel it out, a number box to type it exactly; both edit the same value
export const MsSetting = (props: MsSettingProps) => {
  return (
    <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
      <span className = 'flex items-center gap-1 whitespace-nowrap'>
        { props.label }
        <Info isBelow text = { props.info } />
      </span>
      <Slider
        aria-label = { `${ props.label } slider` }
        className = 'flex h-6 w-28 min-w-0 items-center lg:w-32 xl:w-40'
        max = { props.limit.maximum }
        min = { props.limit.minimum }
        step = { 1 }
        value = { props.value }
        onValueChange = { (value) => props.onChange(value as number) }
      />
      <RangeBox { ...props } label = { `${ props.label } in ms` } />
      <span>ms</span>
    </div>
  );
};

// a number out of range is never clamped into the setting (9 on the way to 900, a slip to 90000): the box keeps it,
// flagged with its range, and names it in the save bar, which holds save off until the box takes a good number or esc
// puts the last good one back; a blur leaves it so. the numbers passed on the way count for nothing then: the setting
// goes back to what it held when the caret came in, so «2.» on the way to 5.2 is never saved. an edited box is ringed
// and says what it was
export const RangeBox = (props: RangeBoxProps) => {
  const report = use(RangeReport);
  // the refused number, while it stands, and the setting's value it left: a reset of the page drops it
  const [ out, setOut ] = useState<{
    at:     number;
    resets: number;
    value:  number;
  }>();
  const atFocus = useRef(props.value);
  const outValue = out?.resets === report.resets ? out.value : undefined;
  const isOut = outValue !== undefined;
  const decimals = props.decimals ?? 0;
  const isEdited = props.was !== undefined && props.was !== props.value;

  const { label } = props;
  const { onOut } = report;
  // a box that leaves the page takes its refusal out of the bar with it
  useEffect(() => () => onOut(label, undefined), [ label, onOut ]);

  const handleOut = (value: number | undefined) => {
    setOut(
      value === undefined
        ? undefined
        : { at: atFocus.current, resets: report.resets, value },
    );
    onOut(
      label,
      value === undefined
        ? undefined
        : `${ label } is ${ value }, the range is ${ props.limit.minimum } to ${ props.limit.maximum }`,
    );
  };

  // the setting moved from elsewhere (its slider): the box's refusal is over
  const handleValue = useEffectEvent((value: number) => {
    if (isOut && value !== out?.at) handleOut(undefined);
  });
  useEffect(() => handleValue(props.value), [ props.value ]);

  return (
    <>
      <NumberField
        aria-label = { props.label }
        // the range is the box's to tell, never the field's to clamp into
        aria-valuemax = { props.limit.maximum }
        aria-valuemin = { props.limit.minimum }
        className = { `${ props.className ?? 'w-16' } h-8 shrink-0 text-right font-sans text-sm text-foreground ${ boxRing(isOut, isEdited) }` }
        // set only while out of range: the field marks a half-typed number invalid on its own
        { ...(isOut ? { 'aria-invalid': true } : {}) }
        step = { props.step ?? 1 }
        value = { outValue ?? props.value }
        onFocus = { () => {
          atFocus.current = props.value;
        } }
        // escape puts the last good value back
        onKeyUp = { (event) => {
          if (event.key === 'Escape' && isOut) handleOut(undefined);
        } }
        onValueChange = { (value) => {
          // the daemon holds whole milliseconds, a speed to two places; the field keeps whatever was typed
          const kept = Number(value.toFixed(decimals));
          const isIn =
            kept >= props.limit.minimum && kept <= props.limit.maximum;
          if (isIn) {
            if (isOut) handleOut(undefined);
            props.onChange(kept);

            return;
          }
          handleOut(kept);
          if (props.value !== atFocus.current) props.onChange(atFocus.current);
        } }
      />
      { isOut && (
        <span className = 'shrink-0 text-xs font-semibold whitespace-nowrap text-destructive tabular-nums'>
          { props.limit.minimum }–{ props.limit.maximum }
        </span>
      ) }
      { !isOut && isEdited && (
        <span className = 'shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums'>
          was { props.was?.toFixed(decimals) }
        </span>
      ) }
    </>
  );
};

// where a box names its refused number: the page's save bar. a reset counts up `resets`, which drops every refusal
export const RangeReport = createContext<RangeReportValue>({
  onOut:  () => undefined,
  resets: 0,
});

const boxRing = (isOut: boolean, isEdited: boolean) => {
  if (isOut)
    return 'border-destructive ring-1 ring-destructive focus-visible:border-destructive focus-visible:ring-destructive/40';

  return isEdited ? 'border-primary ring-1 ring-primary' : '';
};

interface RangeReportValue {
  // a box's label, and its refusal in words; undefined takes it back
  onOut:  (label: string, message: string | undefined) => void;
  resets: number;
}

interface RangeBoxProps {
  className?: string;
  decimals?:  number;
  label:      string;
  limit:      Limit;
  onChange:   (value: number) => void;
  step?:      number;
  value:      number;
  // the saved value; a box whose value differs is an edit
  was?:       number;
}

interface MsSettingProps extends RangeBoxProps {
  info: string;
}
