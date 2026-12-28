import { useCallback, useEffectEvent, useLayoutEffect, useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Toaster } from '@ui/kit/components/sonner';
import { ErrorBoundary } from 'react-error-boundary';
import { toast } from 'sonner';

import { Chain } from '@/components/Chain.tsx';
import { ChainBoard } from '@/components/ChainBoard.tsx';
import { Header } from '@/components/Header.tsx';
import { RangeReport } from '@/components/MsSetting.tsx';
import { PlaybackSettings } from '@/components/PlaybackSettings.tsx';
import { SaveBar } from '@/components/SaveBar.tsx';
import { SectionFallback } from '@/components/SectionFallback.tsx';
import { WaveformContext } from '@/components/Wave.tsx';

import {
  type Answer,
  api,
  type Config,
  type Engine,
  type EngineSettings,
  type Lang,
  LANGS,
  voiceOf,
} from '@/api.ts';
import { langsOf } from '@/draft.ts';
import { waveformOf } from '@/limits.ts';
import { useLang } from '@/useLang.ts';
import { usePreview } from '@/usePreview.ts';
import { useSettings } from '@/useSettings.ts';
import { useStats } from '@/useStats.ts';
import { useWave } from '@/useWave.ts';

export const App = () => {
  const settings = useSettings();
  const { go, lang } = useLang();
  const draft = settings.config;
  const voices = useQuery(voicesOptions);
  const { isDown, playing, status, ...speech } = usePreview();
  const [ samples, setSamples ] = useState<Record<Lang, string>>(SAMPLES);
  // the daemon's reason for the last refused save; the next edit clears it
  const [ refusal, setRefusal ] = useState<string>();
  // each box's refused number, in words, by its label; save stays off while one stands
  const [ outs, setOuts ] = useState<Record<string, string>>({});
  const [ resets, setResets ] = useState(0);
  // stable: a box's unmount effect depends on it
  const handleOut = useCallback(
    (label: string, message: string | undefined) => {
      setOuts((current) => {
        const { [ label ]: _, ...others } = current;

        return message ? { ...others, [ label ]: message } : others;
      });
    },
    [],
  );
  // why launchd did not start x-speak, with the line that does it by hand
  const [ startError, setStartError ] = useState<string>();
  const [ isWeekOpen, setIsWeekOpen ] = useState(false);

  // an action that did not happen says why in a toast
  const report = async (action: Promise<Answer>) => {
    const { error } = await action;
    if (error !== undefined) toast.error(error);
  };

  const wave = useWave(
    { flow: draft?.meterFlowMs, glide: draft?.meterGlideMs },
    (reason) => toast.error(reason),
  );

  const statusData = status.data ?? {};
  const week = useStats();
  const problem = problemOf(
    isDown,
    startError,
    statusData.accessibility === false,
  );
  const start = async () => {
    const { error } = await api.start();
    setStartError(error);
    await status.refetch();
  };
  // x-speak answers again, after a start or on launchd's own retry: an old start error goes, and a page that never
  // read the settings or the engines reads them now
  const recover = useEffectEvent(() => {
    setStartError(undefined);
    if (!settings.config) void settings.reset();
    if (!voices.data) void voices.refetch();
  });
  // before the paint: the last errors are the stopped daemon's, and say nothing to who started it
  useLayoutEffect(() => {
    if (status.isSuccess) recover();
  }, [ status.isSuccess ]);

  if (!draft)
    return (
      <div className = { columnClass }>
        <Header
          edited = { [] }
          lang = { lang }
          problem = { problem }
          settings = {
            <p className = 'm-0 text-sm text-pill-muted'>
              the settings show once x-speak answers
            </p>
          }
          onLang = { go }
          onStart = { isDown ? () => void start() : undefined }
        />
        <p className = 'mt-6 ml-14 text-muted-foreground'>
          { loadingLineOf(isDown, settings.error) }
        </p>
      </div>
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
        [ engine ]: change(config.engines[ engine ] ?? {}),
      },
    }));
  const setChain = (of: Lang, chain: Engine[]) =>
    edit((config) => ({ ...config, chain: { ...config.chain, [ of ]: chain } }));
  const setEngine = (engine: Engine, patch: EngineSettings) =>
    editEngine(engine, (current) => ({ ...current, ...patch }));
  const setVoice = (engine: Engine, voice: string) =>
    editEngine(engine, (current) => {
      const { [ lang ]: _, ...others } = current.voice ?? {};

      return {
        ...current,
        voice: voice ? { ...others, [ lang ]: voice } : others,
      };
    });
  // a ♥ saves at once, outside the save button, and carries no other edit with it
  const setFavourite = async (engine: Engine, voice: string, isOn: boolean) => {
    const answer = await settings.heart({ engine, isOn, voice });
    if (answer) toast.error(`♥ not saved — ${ answer.error }`);
  };
  // the key goes to the keychain and nowhere else: neither the toast nor the page keeps it
  const setKey = async (engine: Engine, key: string) => {
    const { error } = await api.setKey(engine, key);
    if (error !== undefined) {
      toast.error(`key not saved — ${ error }`);

      return error;
    }
    toast.success(`${ engine } key saved in the keychain`);
    await status.refetch();

    return undefined;
  };
  const preview = async (engine: Engine) => {
    const voice = voiceOf(draft, engine, lang);
    const reply = await speech.preview(lang, {
      engine,
      settings: {
        ...draft.engines[ engine ],
        voice: voice ? { [ lang ]: voice } : {},
      },
      text: samples[ lang ],
    });
    if (reply.error) toast.error(reply.error);
  };
  const reset = async () => {
    setRefusal(undefined);
    setOuts({});
    setResets(resets + 1);
    const { error } = await settings.reset();
    if (error) toast.error(error.message);
    else toast('reset to the saved config');
  };
  const save = async () => {
    setRefusal(undefined);
    const answer = await settings.save();
    if (!answer) {
      toast.success('saved · the daemon loaded it');

      return;
    }
    // a reset while the save waited: the reset already said what happened
    if ('wasReset' in answer) return;
    const wayOut = answer.stale ? ' · reset loads them' : '';
    setRefusal(`rejected — ${ answer.error }${ wayOut }`);
  };

  const title = LANGS.find(([ each ]) => each === lang)?.[ 1 ] ?? lang;

  return (
    <RangeReport value = {{ onOut: handleOut, resets }}>
      <WaveformContext value = { waveformOf(draft) }>
        { /* the chain scrolls in its own box, full width so the scrollbar stays at the window's edge; the header and
            the save bar sit outside it, so neither ever lies over a card */ }
        <div className = 'flex h-dvh flex-col'>
          <div className = { `${ widthClass } shrink-0 pt-3` }>
            <Header
              edited = { langsOf(settings.changes) }
              lang = { lang }
              problem = { problem }
              settings = {
                <PlaybackSettings
                  config = { draft }
                  isWaveOn = { wave.isOn }
                  saved = { settings.saved ?? draft }
                  onEdit = { edit }
                  onRestart = { () => void report(api.restart()) }
                  onWave = { wave.setIsOn }
                />
              }
              onLang = { go }
              onStart = { isDown ? () => void start() : undefined }
            />
          </div>
          <main
            data-page-scroll
            // a control tab focus brings in lands clear of the box's top edge
            className = 'min-h-0 flex-1 scroll-pt-4 scroll-pb-4 overflow-y-auto'>
            <div className = { `${ widthClass } pt-4 pb-5` }>
              <ChainBoard
                chain = { draft.chain[ lang ] ?? [] }
                lang = { lang }
                onChain = { setChain }>
                { voices.data ? (
                  <ErrorBoundary
                    FallbackComponent = { SectionFallback }
                    resetKeys = { [ lang ] }>
                    <Chain
                      config = { draft }
                      engines = { voices.data }
                      isDown = { isDown }
                      lang = { lang }
                      sample = { samples[ lang ] }
                      sampleDefault = { SAMPLES[ lang ] }
                      saved = { settings.saved ?? draft }
                      status = { statusData }
                      title = { title }
                      playing = {
                        playing?.lang === lang
                          ? {
                              engine:   playing.engine,
                              heard:    statusData.heard,
                              isPaused: statusData.paused === true,
                            }
                          : undefined
                      }
                      onChain = { (chain) => setChain(lang, chain) }
                      onFavourite = { (engine, voice, isFavourite) =>
                        void setFavourite(engine, voice, isFavourite)
                      }
                      onKey = { setKey }
                      onPause = { () => void report(speech.pause()) }
                      onPreview = { (engine) => void preview(engine) }
                      onSample = { (sample) =>
                        setSamples({ ...samples, [ lang ]: sample })
                      }
                      onSettings = { setEngine }
                      onStop = { () => void report(speech.stop()) }
                      onVoice = { (engine, voice) => setVoice(engine, voice) }
                    />
                  </ErrorBoundary>
                ) : (
                  <p className = 'text-muted-foreground'>
                    { voices.error
                      ? voices.error.message
                      : 'reading the engines…' }
                  </p>
                ) }
              </ChainBoard>
            </div>
          </main>
          <div className = { `${ widthClass } shrink-0 pb-3` }>
            <SaveBar
              count = { settings.count }
              isWeekOpen = { isWeekOpen }
              out = { Object.values(outs)[ 0 ] }
              refusal = { refusal }
              week = { week }
              onReset = { () => void reset() }
              onSave = { () => void save() }
              onWeek = { setIsWeekOpen }
            />
          </div>
          { /* a toast rises clear of the pinned save bar */ }
          <Toaster
            mobileOffset = {{ bottom: 88 }}
            offset = {{ bottom: 88 }}
            position = 'bottom-center'
          />
        </div>
      </WaveformContext>
    </RangeReport>
  );
};

// one centred column: 1120 at 1440, 1320 at 1728, the window minus 24 px gutters below 1168
const widthClass =
  'mx-auto w-[min(100vw-48px,max(1120px,(100vw-1440px)*25/36+1120px),1320px)]';
const columnClass = `${ widthClass } flex min-h-dvh flex-col pt-3`;

// the line under the header before the settings came: the socket's own error means nothing to a reader
const loadingLineOf = (isDown: boolean, error: Error | null | undefined) => {
  if (isDown) return "x-speak isn't running — start it to see its settings";

  return error ? error.message : 'reading the settings…';
};

// hidden while healthy: the header names only what is wrong
const problemOf = (
  isDown: boolean,
  startError: string | undefined,
  isAccessibilityMissing: boolean,
) => {
  if (isDown) return startError ?? "x-speak isn't running";

  return isAccessibilityMissing ? 'accessibility missing' : undefined;
};

const voicesOptions = queryOptions({
  queryFn:         () => api.voices(),
  queryKey:        [ 'voices' ],
  // a daemon that was away, or too old, is asked again until it names its engines
  refetchInterval: (query) => (query.state.data ? false : 5000),
  retry:           false,
  staleTime:       Number.POSITIVE_INFINITY,
});

const SAMPLES: Record<Lang, string> = {
  en: 'FRM-266 shipped in v0.3.85 → see `speak/`',
  ru: 'Привет! Я прочитаю вслух всё, что ты выделишь, — спокойно, чётко и без спешки.',
  uk: 'Привіт! Я прочитаю вголос усе, що ти виділиш, — спокійно, чітко і без поспіху.',
};
