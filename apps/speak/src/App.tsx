import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';

import { ChainBoard } from '@/components/ChainBoard.tsx';
import { Column } from '@/components/Column.tsx';
import { Header } from '@/components/Header.tsx';
import { PlaybackSettings } from '@/components/PlaybackSettings.tsx';
import { type Message, SaveBar } from '@/components/SaveBar.tsx';
import { SectionFallback } from '@/components/SectionFallback.tsx';

import {
  type Answer,
  type Config,
  type Engine,
  type EngineSettings,
  LANGS,
  type Lang,
  api,
  voiceOf,
} from '@/api.ts';
import { usePreview } from '@/usePreview.ts';
import { useSettings } from '@/useSettings.ts';
import { useWave } from '@/useWave.ts';

export const App = () => {
  const settings = useSettings();
  const draft = settings.config;
  const voices = useQuery({
    queryFn: api.voices,
    queryKey: ['voices'],
    // a daemon that was away, or too old, is asked again until it names its engines
    refetchInterval: (query) => (query.state.data ? false : 5000),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const { playing, status, ...speech } = usePreview();
  const [samples, setSamples] = useState<Record<Lang, string>>(SAMPLES);
  const [message, setMessage] = useState<Message>(CLEAN);

  // an action that did not happen says why in the save line
  const report = async (action: Promise<Answer>) => {
    const { error } = await action;
    if (error !== undefined) setMessage({ kind: 'error', text: error });
  };

  const wave = useWave(
    { flow: draft?.meterFlowMs, glide: draft?.meterGlideMs },
    (reason) => setMessage({ kind: 'error', text: reason }),
  );

  if (!draft)
    return (
      <p className='p-4 text-muted-foreground'>
        {settings.error ? settings.error.message : 'reading the settings…'}
      </p>
    );

  const edit = (change: (config: Config) => Config) => {
    settings.edit(change);
    setMessage(UNSAVED);
  };
  const editEngine = (
    engine: Engine,
    change: (current: EngineSettings) => EngineSettings,
  ) =>
    edit((config) => ({
      ...config,
      engines: {
        ...config.engines,
        [engine]: change(config.engines[engine] ?? {}),
      },
    }));
  const setEngine = (engine: Engine, patch: EngineSettings) =>
    editEngine(engine, (current) => ({ ...current, ...patch }));
  const setVoice = (engine: Engine, lang: Lang, voice: string) =>
    editEngine(engine, (current) => {
      const { [lang]: _, ...others } = current.voice ?? {};
      return {
        ...current,
        voice: voice ? { ...others, [lang]: voice } : others,
      };
    });
  // a ♥ saves at once, outside the save button, and carries no other edit with it
  const setFavourite = async (engine: Engine, voice: string, isOn: boolean) => {
    const refusal = await settings.heart({ engine, isOn, voice });
    if (refusal)
      setMessage({ kind: 'error', text: `♥ not saved — ${refusal.error}` });
  };
  const preview = async (engine: Engine, lang: Lang) => {
    const voice = voiceOf(draft, engine, lang);
    const reply = await speech.preview(lang, {
      engine,
      settings: {
        ...draft.engines[engine],
        voice: voice ? { [lang]: voice } : {},
      },
      text: samples[lang],
    });
    if (reply.error) return setMessage({ kind: 'error', text: reply.error });
    setMessage({ text: `▶ ${engine} · ${lang}` });
  };
  const reset = async () => {
    const { error } = await settings.reset();
    setMessage(
      error
        ? { kind: 'error', text: error.message }
        : { text: 'reset to the saved config' },
    );
  };
  const save = async () => {
    const refusal = await settings.save();
    if (!refusal)
      return setMessage({ kind: 'ok', text: 'saved · the daemon loaded it' });
    const wayOut = refusal.stale ? ' · reset loads them' : '';
    setMessage({
      kind: 'error',
      text: `rejected — ${refusal.error}${wayOut}`,
    });
  };

  const statusData = status.data ?? {};
  const healthText = status.error
    ? status.error.message
    : `daemon up${statusData.accessibility === false ? ' · accessibility missing' : ''}${statusData.speaking ? ' · speaking' : ''}`;

  // an edit taken back leaves nothing to save
  const line = message === UNSAVED && !settings.isDirty ? CLEAN : message;

  const columnListJSX = LANGS.map(([lang, title]) => {
    return (
      <ErrorBoundary
        FallbackComponent={SectionFallback}
        key={lang}
        resetKeys={[lang]}>
        <Column
          config={draft}
          engines={voices.data ?? []}
          lang={lang}
          onChain={(chain) =>
            edit((config) => ({
              ...config,
              chain: { ...config.chain, [lang]: chain },
            }))
          }
          onFavourite={(engine, voice, isFavourite) =>
            void setFavourite(engine, voice, isFavourite)
          }
          onPause={() => void report(speech.pause())}
          onPreview={(engine) => void preview(engine, lang)}
          onSample={(sample) => setSamples({ ...samples, [lang]: sample })}
          onSettings={setEngine}
          onStop={() => void report(speech.stop())}
          onVoice={(engine, voice) => setVoice(engine, lang, voice)}
          playing={
            playing?.lang === lang
              ? {
                  engine: playing.engine,
                  isPaused: statusData.paused === true,
                }
              : undefined
          }
          sample={samples[lang]}
          status={statusData}
          title={title}
        />
      </ErrorBoundary>
    );
  });

  return (
    <>
      <Header health={healthText} onStop={() => void report(speech.stop())} />
      <PlaybackSettings
        config={draft}
        isWaveOn={wave.isOn}
        onEdit={edit}
        onWave={wave.setIsOn}
      />
      <ChainBoard
        chain={draft.chain}
        onChain={(chain) => edit((config) => ({ ...config, chain }))}>
        {voices.data ? (
          columnListJSX
        ) : (
          <p className='text-muted-foreground'>
            {voices.error ? voices.error.message : 'reading the engines…'}
          </p>
        )}
      </ChainBoard>
      <SaveBar
        isDirty={settings.isDirty}
        message={line}
        onReset={() => void reset()}
        onSave={() => void save()}
      />
    </>
  );
};

/* Helpers */
const CLEAN: Message = { text: 'no changes' };
const UNSAVED: Message = { text: 'unsaved changes' };

const SAMPLES: Record<Lang, string> = {
  en: 'FRM-266 shipped in v0.3.85 → see `speak/`',
  ru: 'Привет! Я прочитаю вслух всё, что ты выделишь, — спокойно, чётко и без спешки.',
  uk: 'Привіт! Я прочитаю вголос усе, що ти виділиш, — спокійно, чітко і без поспіху.',
};
