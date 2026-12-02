import type { Engine } from '@/api.ts';
import { markOf } from '@/marks/index.ts';

// an engine's identity: its mark on a 24px tile. the brand hue lives here and in the card's top wash, never on a
// control (DESIGN.md, the one voice rule). a dim mark, on a resting card, drops the brand: a muted tile, a grey mark
export const EngineMark = (props: EngineMarkProps) => {
  const mark = markOf(props.engine);
  const markJSX = mark.ink ? (
    <span
      className='size-4'
      style={{
        background: props.isDim ? 'currentColor' : mark.ink,
        mask: `url("${mark.src}") center / contain no-repeat`,
      }}
    />
  ) : (
    <span
      className={`bg-center bg-contain bg-no-repeat ${mark.tile ? 'size-4' : 'size-6'}`}
      style={{ backgroundImage: `url("${mark.src}")` }}
    />
  );

  return (
    <span
      aria-hidden='true'
      className={`inline-grid size-6 shrink-0 place-items-center overflow-hidden rounded-md ${props.isDim ? 'bg-muted text-muted-foreground grayscale' : ''}`}
      data-mark={props.engine}
      style={{ background: props.isDim ? undefined : mark.tile }}>
      {markJSX}
    </span>
  );
};

// the big card's colour field; a black brand, or one with no hue, takes the pill's own dark, which holds at night
export const brandHue = (engine: Engine) =>
  BRAND_HUE[engine] ?? 'var(--color-pill)';

const BRAND_HUE: Partial<Record<Engine, string>> = {
  fish: 'var(--color-brand-fish)',
  gemini: 'var(--color-brand-gemini)',
  kokoro: 'var(--color-brand-kokoro)',
  system: 'var(--color-brand-system)',
};

/* Types */
interface EngineMarkProps {
  engine: Engine;
  isDim?: boolean;
}
