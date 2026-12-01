import system from './com-apple-siri.png';
import elevenlabs from './elevenlabs.svg';
import fish from './fish-audio.svg';
import gemini from './gemini.svg';
import kokoro from './kokoro.svg';
import speechify from './speechify.svg';
import wave from './wave.svg';
import type { Engine } from '@/api.ts';

// each engine's mark. fetched by x:art-kit's logo.ts into this dir (logos.json lists them; `--refresh --store` re-fetches):
// elevenlabs and fish from simple-icons, gemini from svgl, the macOS voice as the mac's own Siri icon. speechify is in
// neither catalogue: its iconmark is the brand kit's own (speechify.ai/brand, SpeechifyAI-iconmark-ink.svg), fetched by
// hand since logo.ts takes no url. kokoro publishes no mark, so its heart is drawn here, as is the wave of an engine
// with none yet.
// a mono mark is a silhouette the tile paints in `ink`; a colour mark is drawn as it ships
export const markOf = (engine: Engine): Mark =>
  MARKS[engine] ?? {
    ink: 'var(--background)',
    src: wave,
    tile: 'var(--muted-foreground)',
  };

const MARKS: Record<Engine, Mark> = {
  elevenlabs: {
    ink: 'var(--background)',
    src: elevenlabs,
    tile: 'var(--foreground)',
  },
  fish: {
    ink: 'var(--color-on-brand)',
    src: fish,
    tile: 'var(--color-brand-fish)',
  },
  gemini: { src: gemini, tile: 'var(--color-gemini-tile)' },
  kokoro: {
    ink: 'var(--color-on-brand)',
    src: kokoro,
    tile: 'var(--color-brand-kokoro)',
  },
  // the brand is black: its small tile takes the page's ink, so it reads at night
  speechify: {
    ink: 'var(--background)',
    src: speechify,
    tile: 'var(--foreground)',
  },
  system: { src: system },
};

/* Types */
export interface Mark {
  ink?: string;
  src: string;
  tile?: string;
}
