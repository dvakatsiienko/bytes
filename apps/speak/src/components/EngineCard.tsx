import { type CSSProperties, type Ref, useState } from 'react';
import { Slider } from '@ui/kit/components/slider';
import { Switch } from '@ui/kit/components/switch';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GripVertical,
  Lock,
  Pause,
  Play,
  Square,
} from 'lucide-react';

import { brandHue, EngineMark } from '@/components/EngineMark.tsx';
import { Hint } from '@/components/Hint.tsx';
import { Info } from '@/components/Info.tsx';
import { KeyRow } from '@/components/KeyRow.tsx';
import { RangeBox } from '@/components/MsSetting.tsx';
import { StateBadge } from '@/components/StateBadge.tsx';
import { VoicePicker } from '@/components/VoicePicker.tsx';
import { Wave } from '@/components/Wave.tsx';

import type { EngineEntry, EngineSettings, Health, Lang } from '@/api.ts';
import { factOf, nameOf, restOf } from '@/facts.ts';
import { type Limit, LIMITS } from '@/limits.ts';
import { markOf } from '@/marks/index.ts';

// a voice in the chain. `lead` is the big card, the first live voice, the one that reads the next F4 and the only one
// wearing its brand; `light` every other live voice; `rest` a benched or out-of-quota voice, one quiet line
export const EngineCard = (props: EngineCardProps) => {
  const name = nameOf(props.engine);
  const [ isOpen, setIsOpen ] = useState(false);
  // a cloud engine with no key: the chain skips it, and its well asks for the key in the wave's place
  const isKeyless = props.status?.state === 'no key';

  // the handle tops the rail, its full width and 44 px tall, so a drag starts wherever the pointer lands; the arrows sit
  // at its foot
  const railJSX = (
    <div className = 'flex w-9 shrink-0 flex-col items-stretch gap-0.5 rounded-l-[15px] border-r border-border/60 bg-background py-1 text-muted-foreground'>
      { /* dnd-kit's keyboard handle too: space picks the card up, arrows move it, space drops */ }
      <Hint
        className = { props.look === 'rest' ? 'my-auto' : '' }
        text = 'drag to reorder'>
        <button
          ref = { props.handleRef }
          aria-label = { `drag ${ name } to reorder` }
          className = 'group grid h-11 w-full cursor-grab touch-none p-px hover:text-foreground focus-visible:relative focus-visible:z-10 active:cursor-grabbing'
          type = 'button'>
          { /* the press area stays square: a rounded box would refuse a press in its corners */ }
          <span className = 'grid place-items-center rounded-lg group-hover:bg-border/60'>
            <GripVertical aria-hidden = 'true' className = 'size-5' />
          </span>
        </button>
      </Hint>
      { props.look !== 'rest' && (
        <div className = 'mt-auto flex flex-col items-center gap-0.5'>
          <Hint text = 'move up'>
            <button
              aria-label = { `move ${ name } up` }
              className = { railButtonClass }
              disabled = { props.rank === 0 }
              type = 'button'
              onClick = { () => props.onMove(-1) }>
              <ArrowUp aria-hidden = 'true' className = 'size-3.5' />
            </button>
          </Hint>
          <Hint text = 'move down'>
            <button
              aria-label = { `move ${ name } down` }
              className = { railButtonClass }
              disabled = { props.isLast }
              type = 'button'
              onClick = { () => props.onMove(1) }>
              <ArrowDown aria-hidden = 'true' className = 'size-3.5' />
            </button>
          </Hint>
        </div>
      ) }
    </div>
  );

  const switchJSX = (
    <label className = 'ml-1 inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none'>
      { props.look !== 'rest' && (
        <span className = 'max-[599px]:hidden'>in the chain</span>
      ) }
      <Switch
        checked
        aria-label = { `${ name } in the ${ props.lang } chain` }
        className = 'cursor-pointer'
        onCheckedChange = { () => props.onLeave() }
      />
    </label>
  );

  // ■ stays beside ▶, greyed while nothing plays, so the row never shifts when a preview starts or stops;
  // a card with no key never plays, and its key field needs the room
  const stopJSX = (size: 'big' | 'small') => (
    <Hint text = { props.playState ? 'stop' : 'nothing plays' }>
      <button
        aria-disabled = { !props.playState }
        className = { `${ roundClass(size, 'plain') } aria-disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:hover:border-muted-foreground/40` }
        type = 'button'
        aria-label = {
          props.playState ? `stop ${ name }` : `stop ${ name }: nothing plays`
        }
        onClick = { props.playState ? props.onStop : undefined }>
        <Square aria-hidden = 'true' className = 'size-3 fill-current' />
      </button>
    </Hint>
  );

  // ▶ starts a preview; while this card plays, ⏸ / ▶ pause and resume it and ■ stops it
  const playJSX = (size: 'big' | 'small') => (
    <span className = 'inline-flex shrink-0 gap-2'>
      { mainJSX(size) }
      { !isKeyless && stopJSX(size) }
    </span>
  );

  const mainJSX = (size: 'big' | 'small') => {
    if (props.playState)
      return (
        <Hint text = { props.playState === 'paused' ? 'resume' : 'pause' }>
          <button
            aria-label = { `${ props.playState === 'paused' ? 'resume' : 'pause' } ${ name }` }
            className = { roundClass(size, 'on') }
            type = 'button'
            onClick = { props.onPause }>
            { props.playState === 'paused' ? (
              <Play aria-hidden = 'true' className = { iconSize(size) } />
            ) : (
              <Pause
                aria-hidden = 'true'
                className = { `${ iconSize(size) } fill-current` }
              />
            ) }
          </button>
        </Hint>
      );
    const lock = props.isDown
      ? "x-speak isn't running"
      : isKeyless && 'no api key: nothing to preview';
    if (lock)
      return (
        <Hint text = { lock }>
          <button
            aria-disabled = 'true'
            aria-label = { `preview ${ name }: ${ lock }` }
            className = { roundClass(size, 'locked') }
            type = 'button'>
            <Lock aria-hidden = 'true' className = 'size-3.5' />
          </button>
        </Hint>
      );

    return (
      <Hint text = 'preview'>
        <button
          aria-label = { `preview ${ name } in ${ props.lang }` }
          className = { roundClass(size, size === 'big' ? 'lead' : 'plain') }
          type = 'button'
          onClick = { props.onPreview }>
          <Play
            aria-hidden = 'true'
            className = { `${ iconSize(size) } fill-current` }
          />
        </button>
      </Hint>
    );
  };

  const voiceJSX = (isBoxed: boolean) => (
    <VoicePicker
      favourites = { props.settings.favourites ?? [] }
      isBoxed = { isBoxed }
      label = { `${ name } voice for ${ props.lang }` }
      options = { props.voiceOptions }
      value = { props.voice }
      onChange = { props.onVoice }
      onFavourite = { props.onFavourite }
    />
  );

  const controlsJSX = (
    <div className = 'flex min-w-0 flex-col gap-0.5 max-[999px]:flex-row max-[999px]:gap-5 max-[599px]:flex-col max-[599px]:gap-0.5 [.lead_&]:max-[999px]:flex-col [.lead_&]:max-[999px]:gap-0.5'>
      <Control
        info = 'how fast the voice talks. too fast → lower it. try 1.0'
        label = 'speed'
        limit = { LIMITS.speed }
        name = { `${ name } speed` }
        step = { 0.05 }
        value = { props.settings.speed ?? LIMITS.speed.default }
        was = { props.saved.speed ?? LIMITS.speed.default }
        onChange = { (value) =>
          props.onSettings({
            speed: unsetAtDefault(
              value,
              props.saved.speed,
              LIMITS.speed.default,
            ),
          })
        }
      />
      <Control
        info = 'how loud the voice is. too quiet → raise it. try 1.5'
        label = 'gain'
        limit = { LIMITS.gain }
        name = { `${ name } gain` }
        step = { 0.1 }
        value = { props.settings.gain ?? LIMITS.gain.default }
        was = { props.saved.gain ?? LIMITS.gain.default }
        onChange = { (value) =>
          props.onSettings({
            gain: unsetAtDefault(value, props.saved.gain, LIMITS.gain.default),
          })
        }
      />
    </div>
  );

  // the well: ▶ and the voice's wave filling the row, then speed and gain; under 1000 wide the two rows stack. the
  // voice sits in the card's top line
  const wellJSX = (
    <div className = 'grid grid-cols-[minmax(0,1fr)_1px_minmax(0,340px)] items-center gap-x-3.5 rounded-xl bg-muted px-2.5 py-1.5 max-[999px]:grid-cols-1 max-[999px]:gap-y-0.5'>
      <div className = 'flex min-w-0 items-center gap-2'>
        { playJSX('small') }
        { isKeyless ? (
          <KeyRow name = { name } onSave = { props.onKey } />
        ) : (
          <span className = 'h-10 min-w-0 flex-1 text-wave'>
            <Wave
              heard = { props.heard }
              heardClass = 'text-primary'
              play = { props.playState }
              seed = { props.engine.id }
            />
          </span>
        ) }
      </div>
      <span className = 'my-1 self-stretch bg-border max-[999px]:hidden' />
      { controlsJSX }
    </div>
  );

  const headLine = isKeyless ? 'the chain skips it' : factOf(props.engine.id);
  const headJSX = (
    <div className = 'flex min-h-[30px] flex-wrap items-center gap-x-2 gap-y-1'>
      <EngineMark engine = { props.engine.id } isDim = { isKeyless } />
      <h2 className = 'm-0 text-base font-semibold whitespace-nowrap'>{ name }</h2>
      <StateBadge state = { props.status } />
      <span
        className = 'min-w-0 truncate text-sm text-muted-foreground'
        title = { headLine }>
        { headLine }
      </span>
      { /* the voice and the switch keep together on the right; a narrow card wraps them under the name. the gap
          clears the switch's 12 px hit area off the picker's focus ring */ }
      <span className = 'ml-auto flex max-w-full min-w-0 items-center gap-3'>
        { voiceJSX(false) }
        { switchJSX }
      </span>
    </div>
  );

  if (props.look === 'rest') {
    const rest =
      props.status && restOf(props.engine.id, props.status, new Date());

    return (
      <div
        className = { `${ cardClass } flex-col bg-transparent` }
        data-engine = { props.engine.id }
        data-look = 'rest'>
        <div className = 'flex'>
          { railJSX }
          <div className = 'flex min-h-[52px] min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 py-2 pr-3.5 pl-3'>
            <EngineMark isDim engine = { props.engine.id } />
            <h2 className = 'm-0 text-base font-semibold whitespace-nowrap text-muted-foreground'>
              { name }
            </h2>
            <StateBadge state = { props.status } />
            <span
              className = 'min-w-0 truncate text-sm text-muted-foreground'
              title = { props.status?.note }>
              { props.status?.note }
            </span>
            <span className = 'flex-1' />
            { rest && (
              <span className = 'inline-flex shrink-0 items-center gap-2 text-sm whitespace-nowrap'>
                <span
                  aria-hidden = 'true'
                  className = 'block h-1 w-24 overflow-hidden rounded-sm bg-border'>
                  <i
                    className = 'block h-full rounded-sm bg-muted-foreground'
                    style = {{ width: `${ Math.round(rest.done * 100) }%` }}
                  />
                </span>
                <b className = 'font-semibold'>{ rest.back }</b>
                <span className = 'text-muted-foreground'>{ rest.in }</span>
              </span>
            ) }
            { !rest &&
              props.status?.state === 'benched' &&
              !props.status.note && (
                <b className = 'shrink-0 text-sm font-semibold'>restarting</b>
              ) }
            <button
              aria-expanded = { isOpen }
              className = 'inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-sm hover:bg-border/40'
              type = 'button'
              onClick = { () => setIsOpen(!isOpen) }>
              controls
              <ChevronDown
                aria-hidden = 'true'
                className = { `size-3.5 transition-transform ${ isOpen ? 'rotate-180' : '' }` }
              />
            </button>
            { isOpen && voiceJSX(false) }
            { switchJSX }
            <Hint text = 'resting: nothing to preview'>
              <button
                aria-disabled = 'true'
                aria-label = { `${ name } rests: nothing to preview` }
                className = { roundClass('small', 'locked') }
                type = 'button'>
                <Lock aria-hidden = 'true' className = 'size-3.5' />
              </button>
            </Hint>
          </div>
        </div>
        { isOpen && <div className = 'px-3 pb-3 pl-12'>{ wellJSX }</div> }
      </div>
    );
  }

  if (props.look === 'lead') {
    const mark = markOf(props.engine.id);

    return (
      <div
        className = { `lead ${ cardClass }` }
        data-engine = { props.engine.id }
        data-look = 'lead'
        style = {{ '--brand': brandHue(props.engine.id) } as CSSProperties}>
        { railJSX }
        <div className = 'flex min-w-0 flex-1 max-[999px]:flex-col'>
          <div
            data-field
            className = 'm-1.5 flex w-[232px] shrink-0 flex-col justify-between rounded-[11px] bg-(--brand) px-3.5 pt-3 pb-2.5 text-white max-[999px]:mb-0 max-[999px]:h-16 max-[999px]:w-auto max-[999px]:flex-row max-[999px]:items-center max-[999px]:justify-start max-[999px]:gap-[18px] max-[999px]:py-0 dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]'>
            <span
              aria-hidden = 'true'
              className = 'block size-5 shrink-0'
              style = {{
                background: '#ffffff',
                mask:       `url("${ mark.src }") center / contain no-repeat`,
              }}
            />
            <span className = 'h-10 min-w-0 max-[999px]:flex-1'>
              <Wave
                heard = { props.heard }
                heardClass = 'text-meter'
                play = { props.playState }
                seed = { props.engine.id }
              />
            </span>
          </div>
          <div className = 'flex min-w-0 flex-1 flex-col gap-0.5 px-[18px] pt-3.5 pb-4'>
            <div className = 'flex min-h-[30px] flex-wrap items-center gap-x-2 gap-y-1'>
              <h2 className = 'm-0 text-2xl leading-tight font-bold tracking-[-0.01em] whitespace-nowrap'>
                { name }
              </h2>
              <StateBadge state = { props.status } />
              <span className = 'font-semibold whitespace-nowrap'>
                reads the next F4
              </span>
              <span className = 'flex-1' />
              { switchJSX }
            </div>
            <span className = 'text-sm text-muted-foreground'>
              { factOf(props.engine.id) }
            </span>
            <div className = 'mt-2 grid grid-cols-[auto_minmax(0,208px)_minmax(min-content,1fr)] items-center gap-4 max-[599px]:grid-cols-[auto_minmax(0,1fr)] max-[599px]:[&>:last-child]:col-span-2'>
              { playJSX('big') }
              { voiceJSX(true) }
              { controlsJSX }
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className = { cardClass } data-engine = { props.engine.id } data-look = 'light'>
      { railJSX }
      <div className = 'flex min-w-0 flex-1 flex-col gap-1.5 pt-2.5 pr-3.5 pb-3 pl-3'>
        { headJSX }
        { wellJSX }
      </div>
    </div>
  );
};

// a setting in the well: its dotted word, a slider to feel it out, a box to type it
const Control = (props: ControlProps) => {
  return (
    <div className = 'flex h-7 min-w-0 flex-1 items-center gap-2 text-sm'>
      <span className = 'w-[42px] shrink-0'>
        <Info label = { props.label } text = { props.info } />
      </span>
      <Slider
        aria-label = { `${ props.name } slider` }
        className = 'flex h-6 min-w-0 flex-1 items-center [&_[data-slot=slider-thumb]]:cursor-grab [&_[data-slot=slider-track]]:bg-muted-foreground/40'
        max = { props.limit.maximum }
        min = { props.limit.minimum }
        step = { props.step }
        value = { props.value }
        onValueChange = { (value) => props.onChange(value as number) }
      />
      <RangeBox
        className = 'w-[54px]'
        decimals = { props.step < 0.1 ? 2 : 1 }
        label = { props.name }
        limit = { props.limit }
        step = { props.step }
        value = { props.value }
        was = { props.was }
        onChange = { props.onChange }
      />
    </div>
  );
};

const cardClass = 'flex min-w-0 rounded-2xl border border-border bg-card';

const railButtonClass =
  'inline-grid size-6 place-items-center rounded-full focus-visible:relative focus-visible:z-10 hover:bg-border/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35';

const roundClass = (
  size: 'big' | 'small',
  tone: 'lead' | 'locked' | 'on' | 'plain',
) =>
  `inline-grid shrink-0 place-items-center rounded-full border ${ size === 'big' ? 'size-12' : 'size-8' } ${ TONES[ tone ] }`;

const TONES = {
  // the big card's ▶ is the page's ink, the pill's own play
  lead: 'border-foreground bg-foreground text-background hover:opacity-90',
  locked:
    'cursor-not-allowed border-dashed border-muted-foreground/60 text-muted-foreground',
  on: 'border-primary bg-primary text-primary-foreground',
  plain:
    'border-muted-foreground/40 bg-card text-foreground hover:border-muted-foreground',
};

const iconSize = (size: 'big' | 'small') =>
  size === 'big' ? 'size-5' : 'size-3.5';

// a setting the file never held, moved back to its default, is no edit: the file stays without it
const unsetAtDefault = (
  value: number,
  saved: number | undefined,
  fallback: number,
) => (saved === undefined && value === fallback ? undefined : value);

interface EngineCardProps {
  engine:       EngineEntry;
  handleRef?:   Ref<HTMLButtonElement>;
  // how far the card's preview is, 0 to 1
  heard?:       number | undefined;
  // x-speak does not answer: nothing can be heard, so every ▶ is locked
  isDown:       boolean;
  isLast:       boolean;
  lang:         Lang;
  look:         'lead' | 'light' | 'rest';
  onFavourite:  (voice: string, isFavourite: boolean) => void;
  // why the key was not kept; nothing when it was
  onKey:        (key: string) => Promise<string | undefined>;
  onLeave:      () => void;
  onMove:       (step: -1 | 1) => void;
  onPause:      () => void;
  onPreview:    () => void;
  onSettings:   (patch: EngineSettings) => void;
  onStop:       () => void;
  onVoice:      (voice: string) => void;
  playState?:   'playing' | 'paused' | undefined;
  rank:         number;
  // the engine's settings as saved: an edited box says what it was
  saved:        EngineSettings;
  settings:     EngineSettings;
  status?:      Health | undefined;
  voice:        string;
  voiceOptions: [string, string][];
}

interface ControlProps {
  info:     string;
  label:    string;
  limit:    Limit;
  name:     string;
  onChange: (value: number) => void;
  step:     number;
  value:    number;
  was:      number;
}
