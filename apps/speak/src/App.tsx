import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Toaster } from '@ui/kit/components/sonner';
import { ErrorBoundary } from 'react-error-boundary';
import { toast } from 'sonner';

import { Chain } from '@/components/Chain.tsx';
import { ChainBoard } from '@/components/ChainBoard.tsx';
import { Header } from '@/components/Header.tsx';
import { PlaybackSettings } from '@/components/PlaybackSettings.tsx';
import { SaveBar } from '@/components/SaveBar.tsx';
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
import { langsOf } from '@/draft.ts';
import { useLang } from '@/useLang.ts';
import { usePreview } from '@/usePreview.ts';
import { useSettings } from '@/useSettings.ts';
import { useWave } from '@/useWave.ts';

export const App = () => {
  const settings = useSettings();
  const { go, lang } = useLang();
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
  // the daemon's reason for the last refused save; the next edit clears it
  const [refusal, setRefusal] = useState<string>();

  // an action that did not happen says why in a toast
  const report = async (action: Promise<Answer>) => {
    const { error } = await action;
    if (error !== undefined) toast.error(error);
  };

  const wave = useWave(
    { flow: draft?.meterFlowMs, glide: draft?.meterGlideMs },
    (reason) => toast.error(reason),
  );

  if (!draft)
    return (
      <p className='p-4 text-muted-foreground'>
        {settings.error ? settings.error.message : 'reading the settings…'}
      </p>
    );

  const edit = (change: (config: Config) => Config) => {
    setRefusal(undefined);
    settings.edit(change);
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
  const setVoice = (engine: Engine, voice: string) =>
    editEngine(engine, (current) => {
      const { [lang]: _, ...others } = current.voice ?? {};
      return {
        ...current,
        voice: voice ? { ...others, [lang]: voice } : others,
      };
    });
  // a ♥ saves at once, outside the save button, and carries no other edit with it
  const setFavourite = async (engine: Engine, voice: string, isOn: boolean) => {
    const answer = await settings.heart({ engine, isOn, voice });
    if (answer) toast.error(`♥ not saved — ${answer.error}`);
  };
  const preview = async (engine: Engine) => {
    const voice = voiceOf(draft, engine, lang);
    const reply = await speech.preview(lang, {
      engine,
      settings: {
        ...draft.engines[engine],
        voice: voice ? { [lang]: voice } : {},
      },
      text: samples[lang],
    });
    if (reply.error) toast.error(reply.error);
  };
  const reset = async () => {
    setRefusal(undefined);
    const { error } = await settings.reset();
    if (error) toast.error(error.message);
    else toast('reset to the saved config');
  };
  const save = async () => {
    const answer = await settings.save();
    if (!answer) return toast.success('saved · the daemon loaded it');
    const wayOut = answer.stale ? ' · reset loads them' : '';
    setRefusal(`rejected — ${answer.error}${wayOut}`);
  };

  const statusData = status.data ?? {};
  // hidden while healthy: the header names only what is wrong
  const problem =
    status.error?.message ??
    (statusData.accessibility === false ? 'accessibility missing' : undefined);

  const title = LANGS.find(([each]) => each === lang)?.[1] ?? lang;

  return (
    <div className={columnClass}>
      <Header
        edited={langsOf(settings.changes)}
        lang={lang}
        onLang={go}
        onStop={() => void report(speech.stop())}
        problem={problem}
        settings={
          <PlaybackSettings
            config={draft}
            isWaveOn={wave.isOn}
            onEdit={edit}
            onWave={wave.setIsOn}
            saved={settings.saved ?? draft}
          />
        }
      />
      <main className='pt-4 pb-5'>
        <ChainBoard
          chain={draft.chain}
          onChain={(chain) => edit((config) => ({ ...config, chain }))}>
          {voices.data ? (
            <ErrorBoundary
              FallbackComponent={SectionFallback}
              resetKeys={[lang]}>
              <Chain
                config={draft}
                engines={voices.data}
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
                onPreview={(engine) => void preview(engine)}
                onSample={(sample) =>
                  setSamples({ ...samples, [lang]: sample })
                }
                onSettings={setEngine}
                onStop={() => void report(speech.stop())}
                onVoice={(engine, voice) => setVoice(engine, voice)}
                playing={
                  playing?.lang === lang
                    ? {
                        engine: playing.engine,
                        isPaused: statusData.paused === true,
                      }
                    : undefined
                }
                sample={samples[lang]}
                sampleDefault={SAMPLES[lang]}
                saved={settings.saved ?? draft}
                status={statusData}
                title={title}
              />
            </ErrorBoundary>
          ) : (
            <p className='text-muted-foreground'>
              {voices.error ? voices.error.message : 'reading the engines…'}
            </p>
          )}
        </ChainBoard>
      </main>
      <SaveBar
        count={settings.count}
        onReset={() => void reset()}
        onSave={() => void save()}
        refusal={refusal}
      />
      {/* a toast rises clear of the pinned save bar */}
      <Toaster
        mobileOffset={{ bottom: 88 }}
        offset={{ bottom: 88 }}
        position='bottom-center'
      />
    </div>
  );
};

/* Styles */
// one centred column: 1120 at 1440, 1320 at 1728, the window minus 24 px gutters below 1168
const columnClass =
  'mx-auto flex min-h-dvh w-[min(100vw-48px,max(1120px,(100vw-1440px)*25/36+1120px),1320px)] flex-col pt-3';

/* Helpers */

const SAMPLES: Record<Lang, string> = {
  en: 'FRM-266 shipped in v0.3.85 → see `speak/`',
  ru: 'Привет! Я прочитаю вслух всё, что ты выделишь, — спокойно, чётко и без спешки.',
  uk: 'Привіт! Я прочитаю вголос усе, що ти виділиш, — спокійно, чітко і без поспіху.',
};
