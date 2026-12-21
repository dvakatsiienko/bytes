import { describe, expect, it } from 'vitest';

import schema from './contract/config.schema.json';
import {
  type Config,
  type EngineSettings,
  LANGS,
  type Waveform,
  WAVEFORMS,
} from './src/api.ts';
import { waveformOf } from './src/limits.ts';

// a name in one and not the other is a type error
const SETTINGS = {
  chain:        true,
  cleaner:      true,
  engines:      true,
  firstAudioMs: true,
  meterFlowMs:  true,
  meterGlideMs: true,
  volume:       true,
  waveform:     true,
} satisfies Record<keyof Config, true> &
  Record<keyof typeof schema.properties, true>;
const ENGINE = {
  favourites: true,
  gain:       true,
  model:      true,
  speed:      true,
  voice:      true,
} satisfies Record<keyof EngineSettings, true> &
  Record<keyof typeof schema.$defs.settings.properties, true>;

describe('the page and the schema', () => {
  it('name the same settings', () => {
    expect(Object.keys(schema.properties).sort()).toEqual(
      Object.keys(SETTINGS).sort(),
    );
    expect(Object.keys(schema.$defs.settings.properties).sort()).toEqual(
      Object.keys(ENGINE).sort(),
    );
  });

  it('name the same languages', () => {
    expect(schema.properties.chain.propertyNames.enum).toEqual(
      LANGS.map(([ lang ]) => lang),
    );
  });

  it('name the same waveforms', () => {
    expect(schema.properties.waveform.enum).toEqual([ ...WAVEFORMS ]);
  });

  it('draw a waveform this build does not know as the default', () => {
    const config = { chain: {}, engines: {}, firstAudioMs: 900 };

    expect(waveformOf({ ...config, waveform: 'sparkles' as Waveform })).toBe(
      schema.properties.waveform.default,
    );
  });
});
