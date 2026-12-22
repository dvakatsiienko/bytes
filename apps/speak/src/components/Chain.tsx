import type { ReactNode } from 'react';
import { useSortable } from '@dnd-kit/react/sortable';
import { Switch } from '@ui/kit/components/switch';
import { Lock, Pause, Play, Square, Undo2 } from 'lucide-react';

import { EngineCard } from '@/components/EngineCard.tsx';
import { EngineMark } from '@/components/EngineMark.tsx';
import { Hint } from '@/components/Hint.tsx';
import { StateBadge } from '@/components/StateBadge.tsx';
import { Wave } from '@/components/Wave.tsx';

import {
  type Config,
  type Engine,
  type EngineEntry,
  type EngineSettings,
  entryOf,
  type Health,
  type Lang,
  type Status,
  voiceOf,
} from '@/api.ts';
import { nameOf } from '@/facts.ts';

// one language's page: the sample line, its chain top to bottom along a number line, then the engines off the line.
// the big card is the first live voice, so it moves down when the lead rests
export const Chain = (props: ChainProps) => {
  const chain = props.config.chain[ props.lang ] ?? [];
  const healthOf = (engine: Engine) => props.status.engines?.[ engine ];
  const lead = chain.find((engine) => isLive(healthOf(engine)));
  const offLine = props.engines.filter(
    (entry) =>
      entry.languages.includes(props.lang) && !chain.includes(entry.id),
  );
  const last = chain.at(-1);

  const itemListJSX = chain.map((engine, rank) => {
    const entry = entryOf(props.engines, engine);
    const health = healthOf(engine);

    return (
      <ChainItem
        key = { engine }
        engine = { engine }
        isLead = { engine === lead }
        isSkipped = { !isLive(health) }
        lang = { props.lang }
        rank = { rank }>
        { (handleRef) => (
          <EngineCard
            engine = { entry }
            handleRef = { handleRef }
            heard = { props.playing?.heard }
            isDown = { props.isDown }
            isLast = { rank === chain.length - 1 }
            lang = { props.lang }
            look = { lookOf(engine === lead, health) }
            rank = { rank }
            saved = { props.saved.engines[ engine ] ?? {} }
            settings = { props.config.engines[ engine ] ?? {} }
            status = { health }
            voice = { voiceOf(props.config, engine, props.lang) }
            voiceOptions = { voiceOptions(entry, props.lang) }
            playState = {
              props.playing?.engine === engine
                ? playStateOf(props.playing.isPaused)
                : undefined
            }
            onFavourite = { (voice, isFavourite) =>
              props.onFavourite(engine, voice, isFavourite)
            }
            onKey = { (key) => props.onKey(engine, key) }
            onLeave = { () =>
              props.onChain(chain.filter((each) => each !== engine))
            }
            onMove = { (step) => props.onChain(swap(chain, rank, rank + step)) }
            onPause = { props.onPause }
            onPreview = { () => props.onPreview(engine) }
            onSettings = { (patch) => props.onSettings(engine, patch) }
            onStop = { props.onStop }
            onVoice = { (voice) => props.onVoice(engine, voice) }
          />
        ) }
      </ChainItem>
    );
  });

  const offListJSX = offLine.map((entry) => {
    const name = nameOf(entry);

    return (
      <li
        key = { entry.id }
        className = 'flex h-[52px] items-center gap-2.5 rounded-[14px] border border-dashed border-border pr-3 pl-3.5 max-[599px]:gap-2 max-[599px]:pr-2 max-[599px]:pl-2.5'
        data-engine = { entry.id }
        data-look = 'off'>
        <EngineMark isDim engine = { entry.id } />
        <h2 className = 'm-0 text-base font-semibold whitespace-nowrap text-muted-foreground'>
          { name }
        </h2>
        { /* it reads nothing here, so «live» would lie; what would hold it back is still said */ }
        { !isLive(healthOf(entry.id)) && (
          <StateBadge state = { healthOf(entry.id) } />
        ) }
        <span className = 'flex-1' />
        <span className = 'h-6 w-[132px] min-w-0 text-wave max-[599px]:hidden'>
          <Wave
            bars = { 33 }
            heard = { props.playing?.heard }
            heardClass = 'text-primary'
            seed = { entry.id }
            play = {
              props.playing?.engine === entry.id
                ? playStateOf(props.playing.isPaused)
                : undefined
            }
          />
        </span>
        <OffPlay
          isDown = { props.isDown }
          isOutOfQuota = { healthOf(entry.id)?.state === 'no quota' }
          lang = { props.lang }
          name = { name }
          playState = {
            props.playing?.engine === entry.id
              ? playStateOf(props.playing.isPaused)
              : undefined
          }
          onPause = { props.onPause }
          onPreview = { () => props.onPreview(entry.id) }
          onStop = { props.onStop }
        />
        <label className = 'ml-2 inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none'>
          <span className = 'max-[599px]:hidden'>in the { props.lang } chain</span>
          <Switch
            aria-label = { `${ name } in the ${ props.lang } chain` }
            checked = { false }
            className = 'cursor-pointer'
            onCheckedChange = { () => props.onChain([ ...chain, entry.id ]) }
          />
        </label>
      </li>
    );
  });

  const endName = last && nameOf(entryOf(props.engines, last));

  return (
    <section
      aria-label = { props.title }
      className = 'scroll-mt-24'
      id = { `col-${ props.lang }` }>
      <div className = 'mb-3 ml-14 flex h-10 items-center rounded-[10px] border border-border bg-card text-sm max-[599px]:ml-10'>
        <label
          className = 'flex h-full items-center rounded-l-[9px] border-r border-border bg-background px-3 whitespace-nowrap text-muted-foreground'
          htmlFor = { `sample-${ props.lang }` }>
          sample line
        </label>
        <input
          className = 'h-full min-w-0 flex-1 bg-transparent px-3 text-foreground -outline-offset-2'
          id = { `sample-${ props.lang }` }
          type = 'text'
          value = { props.sample }
          onChange = { (event) => props.onSample(event.target.value) }
        />
        <Hint text = 'back to the default line'>
          <button
            aria-label = 'reset the sample line'
            className = 'mr-1.5 inline-grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-border/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'
            disabled = { props.sample === props.sampleDefault }
            type = 'button'
            onClick = { () => props.onSample(props.sampleDefault) }>
            <Undo2 aria-hidden = 'true' className = 'size-3.5' />
          </button>
        </Hint>
      </div>
      <ol className = 'm-0 flex list-none flex-col p-0'>
        { itemListJSX }
        <li className = 'grid grid-cols-[56px_minmax(0,1fr)] max-[599px]:grid-cols-[40px_minmax(0,1fr)]'>
          <span className = 'flex justify-center pt-1'>
            <u className = 'block size-2.5 rounded-full border-2 border-muted-foreground/70' />
          </span>
          <p className = 'm-0 text-sm'>
            { endName ? `past the ${ endName }, silence.` : 'no voice reads.' }
            { offLine.length > 0 && ' off the line:' }
          </p>
        </li>
      </ol>
      { offLine.length > 0 && (
        <ul className = 'mt-2 ml-14 flex list-none flex-col gap-2 p-0 max-[599px]:ml-10'>
          { offListJSX }
        </ul>
      ) }
    </section>
  );
};

// a voice's place on the number line: its numeral, the line down to the next, its card. only a chain card registers
// with dnd-kit, which stamps role and a tab stop on what it registers
const ChainItem = (props: ChainItemProps) => {
  const sortable = useSortable({
    accept: props.lang,
    group:  props.lang,
    id:     `${ props.lang }:${ props.engine }`,
    index:  props.rank,
    type:   props.lang,
  });

  return (
    <li
      ref = { sortable.ref }
      className = { `grid grid-cols-[56px_minmax(0,1fr)] max-[599px]:grid-cols-[40px_minmax(0,1fr)] ${ sortable.isDropTarget ? '[&>div]:outline-2 [&>div]:outline-primary' : '' }` }>
      <span className = 'flex flex-col items-center pt-3.5'>
        <b
          className = { `text-[28px] leading-none font-bold tabular-nums ${ props.isLead ? 'text-foreground' : 'text-muted-foreground/80' } ${ props.isSkipped ? 'text-transparent [-webkit-text-stroke:1.5px_var(--muted-foreground)]' : '' }` }>
          { props.rank + 1 }
        </b>
        <s
          className = { `mt-2 min-h-1.5 w-0 flex-1 border-l-2 border-border ${ props.isSkipped ? 'border-dashed' : '' }` }
        />
      </span>
      <div className = 'mb-2 min-w-0'>{ props.children(sortable.handleRef) }</div>
    </li>
  );
};

// an off-the-line row's ▶: a preview, ⏸ while it plays, locked while nothing can play it; ■ sits beside it always,
// greyed while nothing plays, so the row never shifts when a preview starts or stops
const OffPlay = (props: OffPlayProps) => (
  <span className = 'inline-flex shrink-0 gap-1.5'>
    <OffMain { ...props } />
    <Hint text = { props.playState ? 'stop' : 'nothing plays' }>
      <button
        aria-disabled = { !props.playState }
        className = { `${ offButtonClass } aria-disabled:cursor-not-allowed aria-disabled:opacity-35` }
        type = 'button'
        aria-label = {
          props.playState
            ? `stop ${ props.name }`
            : `stop ${ props.name }: nothing plays`
        }
        onClick = { props.playState ? props.onStop : undefined }>
        <Square aria-hidden = 'true' className = 'size-2.5 fill-current' />
      </button>
    </Hint>
  </span>
);

const OffMain = (props: OffPlayProps) => {
  if (props.playState)
    return (
      <Hint text = { props.playState === 'paused' ? 'resume' : 'pause' }>
        <button
          aria-label = { `${ props.playState === 'paused' ? 'resume' : 'pause' } ${ props.name }` }
          className = { `${ offButtonClass } border-primary bg-primary text-primary-foreground` }
          type = 'button'
          onClick = { props.onPause }>
          { props.playState === 'paused' ? (
            <Play aria-hidden = 'true' className = 'size-3 fill-current' />
          ) : (
            <Pause aria-hidden = 'true' className = 'size-3 fill-current' />
          ) }
        </button>
      </Hint>
    );
  const why = lockOf(props.isDown, props.isOutOfQuota);
  if (why)
    return (
      <Hint text = { why }>
        <button
          aria-disabled = 'true'
          aria-label = { `preview ${ props.name }: ${ why }` }
          className = { `${ offButtonClass } cursor-not-allowed border-dashed bg-transparent text-muted-foreground` }
          type = 'button'>
          <Lock aria-hidden = 'true' className = 'size-3' />
        </button>
      </Hint>
    );

  return (
    <Hint text = 'preview'>
      <button
        aria-label = { `preview ${ props.name } in ${ props.lang }` }
        className = { `${ offButtonClass } hover:border-muted-foreground` }
        type = 'button'
        onClick = { props.onPreview }>
        <Play aria-hidden = 'true' className = 'size-3 fill-current' />
      </button>
    </Hint>
  );
};

const offButtonClass =
  'inline-grid size-7 shrink-0 place-items-center rounded-full border border-border bg-card';

const lockOf = (isDown: boolean, isOutOfQuota: boolean) => {
  if (isDown) return "x-speak isn't running";

  return isOutOfQuota ? 'out of quota: nothing to preview' : undefined;
};

const isLive = (health?: Health) => !health || health.state === 'live';

// a card with no key keeps its height: its well is where the key goes
const lookOf = (isLead: boolean, health?: Health) => {
  if (isLead) return 'lead';

  return isLive(health) || health?.state === 'no key' ? 'light' : 'rest';
};

const playStateOf = (isPaused: boolean) => (isPaused ? 'paused' : 'playing');

const swap = (chain: Engine[], from: number, to: number) => {
  const next = [ ...chain ];
  [ next[ from ], next[ to ] ] = [ next[ to ] as Engine, next[ from ] as Engine ];

  return next;
};

const voiceOptions = (entry: EngineEntry, lang: Lang) =>
  entry.voices
    .filter((voice) => !voice.lang || voice.lang === lang)
    .map((voice): [string, string] => [ voice.id, voice.name ]);

interface OffPlayProps {
  isDown:       boolean;
  isOutOfQuota: boolean;
  lang:         Lang;
  name:         string;
  onPause:      () => void;
  onPreview:    () => void;
  onStop:       () => void;
  playState?:   'playing' | 'paused' | undefined;
}

interface ChainProps {
  config:      Config;
  engines:     EngineEntry[];
  isDown:      boolean;
  lang:        Lang;
  onChain:     (chain: Engine[]) => void;
  onFavourite: (engine: Engine, voice: string, isFavourite: boolean) => void;
  onKey:       (engine: Engine, key: string) => Promise<string | undefined>;
  onPause:     () => void;
  onPreview:   (engine: Engine) => void;
  onSample:    (sample: string) => void;
  onSettings:  (engine: Engine, patch: EngineSettings) => void;
  onStop:      () => void;
  onVoice:     (engine: Engine, voice: string) => void;
  playing?:
    | { engine: Engine; heard?: number | undefined; isPaused: boolean }
    | undefined;
  sample:        string;
  sampleDefault: string;
  saved:         Config;
  status:        Status;
  title:         string;
}

interface ChainItemProps {
  children:  (handleRef: (element: Element | null) => void) => ReactNode;
  engine:    Engine;
  isLead:    boolean;
  isSkipped: boolean;
  lang:      Lang;
  rank:      number;
}
