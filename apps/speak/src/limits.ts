// the settings' ranges and defaults, as the daemon holds them: both read contract/config.schema.json
import schema from '../contract/config.schema.json';
import { type Config, type Waveform, WAVEFORMS } from './api.ts';

const { properties } = schema;
const engine = schema.$defs.settings.properties;

export const LIMITS = {
  firstAudioMs: properties.firstAudioMs,
  gain:         engine.gain,
  meterFlowMs:  properties.meterFlowMs,
  meterGlideMs: properties.meterGlideMs,
  speed:        engine.speed,
};

export interface Limit {
  maximum: number;
  minimum: number;
}

// the waveform a file that names none draws
const WAVEFORM_DEFAULT = properties.waveform.default as Waveform;

// the style the page draws: a name this build does not draw is the default's, as the daemon reads it
export const waveformOf = (config: Config) =>
  WAVEFORMS.find((style) => style === config.waveform) ?? WAVEFORM_DEFAULT;
