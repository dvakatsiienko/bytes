// the settings' ranges and defaults, as the daemon holds them: both read contract/config.schema.json
import schema from '../contract/config.schema.json';
import type { Waveform } from './api.ts';

const { properties } = schema;
const engine = schema.$defs.settings.properties;

export const LIMITS = {
  firstAudioMs: properties.firstAudioMs,
  gain: engine.gain,
  meterFlowMs: properties.meterFlowMs,
  meterGlideMs: properties.meterGlideMs,
  speed: engine.speed,
};

/* Types */
export interface Limit {
  maximum: number;
  minimum: number;
}

// the waveform a file that names none draws
export const WAVEFORM_DEFAULT = properties.waveform.default as Waveform;
