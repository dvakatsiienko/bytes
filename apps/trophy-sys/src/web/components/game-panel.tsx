import { useMemo, useState } from 'react';

import type { GameDetail, Trophy, TrophyGroup } from '../../shared/types.ts';
import {
  barRender,
  GRADE_MARK,
  progressTone,
  REFRESH_FAILED,
} from '../helpers/format.ts';
import { countShare, countTotal } from '../helpers/stats.ts';
import {
  EARNED_MODE_HINT,
  EARNED_MODE_LABEL,
  EARNED_MODE_ORDER,
  type EarnedMode,
  trophiesArrange,
  TROPHY_SORT_HINT,
  TROPHY_SORT_LABEL,
  TROPHY_SORT_ORDER,
  type TrophySort,
} from '../helpers/trophy-sort.ts';
import { useStored } from '../hooks/use-stored.ts';
import { PlatformBadge } from './platform-badge.tsx';
import { SelectControl } from './select-control.tsx';
import { TrophyRow } from './trophy-row.tsx';

export const GamePanel = (props: GamePanelProps) => {
  const [ query, setQuery ] = useState('');
  const [ sort, setSort ] = useStored<TrophySort>(
    'trophy-sort',
    'easiest',
    TROPHY_SORT_ORDER,
  );
  const [ earnedMode, setEarnedMode ] = useStored<EarnedMode>(
    'trophy-earned-mode',
    'mixed',
    EARNED_MODE_ORDER,
  );

  const needle = query.trim().toLowerCase();

  const shown = useMemo(() => {
    // Description too, not just name — "collect" finds the collectathons.
    const matches = (trophy: Trophy) =>
      !needle ||
      trophy.name.toLowerCase().includes(needle) ||
      trophy.detail.toLowerCase().includes(needle);

    return trophiesArrange(
      (props.game?.trophies ?? []).filter(matches),
      sort,
      earnedMode,
    );
  }, [ props.game, needle, sort, earnedMode ]);

  if (!props.game)
    return (
      <section className = 'panel grid place-items-center text-dim'>
        loading trophy set…
      </section>
    );

  const hasPlatinum = props.game.earned.platinum > 0;
  const share = countShare(props.game);
  // PSN has no trophy record before a first launch, so its zeros mean «unknown».
  const isNeverStarted =
    props.game.source === 'psn-purchased' &&
    !props.game.isPlaytimeMissing &&
    !props.game.playSeconds &&
    !props.game.playedAt;

  return (
    <section className = 'panel flex min-h-0 min-w-0 flex-col'>
      <span className = 'panel-title select-text'>{ props.game.name }</span>

      <div className = 'flex items-center gap-4 border-b border-line px-4 py-3'>
        <img
          alt = ''
          className = 'size-14 border border-line bg-bg-soft object-contain'
          height = { 56 }
          src = { props.game.iconUrl }
          width = { 56 }
        />

        <div className = 'min-w-0'>
          <p className = 'flex items-baseline gap-2'>
            <span className = 'glow truncate text-base text-orange select-text'>
              { props.game.name }
            </span>
            { hasPlatinum && (
              <span className = 'glow shrink-0 text-sm text-platinum'>
                { GRADE_MARK.platinum }
              </span>
            ) }
          </p>
          <p className = 'mt-1 flex items-center gap-1.5 text-[12px] text-dim'>
            <PlatformBadge platform = { props.game.platform } />
            { hasPlatinum && (
              <span className = 'shrink-0 border border-platinum/50 bg-platinum/10 px-1 py-px text-[12px] leading-none tracking-[0.12em] text-platinum'>
                PLATINUM
              </span>
            ) }
            <span>
              { isNeverStarted
                ? 'no trophies yet'
                : `${ countTotal(props.game.earned) }/${ countTotal(props.game.defined) } trophies` }
            </span>
          </p>
        </div>

        <div className = 'ml-auto shrink-0 text-right text-[12px]'>
          <span className = { progressTone(share) }>{ barRender(share, 18) }</span>
          <span className = 'block text-dim'>{ share }%</span>
          { props.game.progress !== share && (
            <span className = 'block text-mute'>{ props.game.progress }% psn</span>
          ) }
        </div>
      </div>

      <div className = 'flex flex-wrap items-center gap-2 border-b border-line px-4 py-2'>
        <input
          className = 'hint min-w-0 flex-1 border border-line bg-bg-soft px-2 py-1 text-[12px] text-fg placeholder:text-dim focus:border-orange focus:outline-none'
          data-hint = 'Filters trophies by name and description.'
          placeholder = 'filter trophies…'
          type = 'search'
          value = { query }
          onChange = { (event) => setQuery(event.target.value) }
        />
        <SelectControl
          className = 'shrink-0'
          hint = { TROPHY_SORT_HINT[ sort ] }
          labels = { TROPHY_SORT_LABEL }
          options = { TROPHY_SORT_ORDER }
          value = { sort }
          onChange = { setSort }
        />

        <SelectControl
          className = 'shrink-0'
          hint = { EARNED_MODE_HINT[ earnedMode ] }
          labels = { EARNED_MODE_LABEL }
          options = { EARNED_MODE_ORDER }
          value = { earnedMode }
          onChange = { setEarnedMode }
        />
      </div>

      { props.error && (
        <div className = 'border-b border-line px-4 py-1 text-[12px] text-dim'>
          { REFRESH_FAILED }
        </div>
      ) }

      { shown.length !== props.game.trophies.length && (
        <div className = 'border-b border-line px-4 py-1 text-[12px] text-dim'>
          showing { shown.length } of { props.game.trophies.length }
        </div>
      ) }

      <div className = 'min-h-0 flex-1 overflow-y-auto'>
        { props.game.groups.length > 1 ? (
          props.game.groups.map((group) => {
            const inGroup = shown.filter((trophy) => trophy.group === group.id);
            // A section with nothing left would leave a stranded header.
            if (inGroup.length === 0) return null;

            return (
              <GroupSection key = { group.id } group = { group } trophies = { inGroup } />
            );
          })
        ) : (
          <ul>
            { shown.map((trophy) => {
              return <TrophyRow key = { trophy.id } trophy = { trophy } />;
            }) }
          </ul>
        ) }
      </div>
    </section>
  );
};

const GroupSection = ({
  group,
  trophies,
}: {
  group:    TrophyGroup;
  trophies: Trophy[];
}) => {
  // Counts come from the group, not the rendered rows — a search filters the
  // rows but must not rewrite the group's completion figure.
  const earned = countTotal(group.earned);
  const defined = countTotal(group.defined);
  const groupShare = countShare(group);

  return (
    <>
      <header className = 'sticky top-0 z-10 flex items-center gap-3 border-y border-line bg-bg-lift px-4 py-1.5 text-[12px]'>
        <span className = 'truncate tracking-[0.15em] text-orange uppercase select-text'>
          { group.id === 'default' ? 'base game' : group.name }
        </span>
        <span className = 'shrink-0 text-mute'>
          { earned } of { defined }
        </span>

        <span className = 'ml-auto flex shrink-0 items-center gap-2'>
          <span className = { groupShare === 100 ? 'text-green' : 'text-yellow' }>
            { barRender(groupShare, 10) }
          </span>
          <span className = 'w-8 text-right text-dim'>{ groupShare }%</span>
        </span>
      </header>

      <ul>
        { trophies.map((trophy) => {
          return <TrophyRow key = { trophy.id } trophy = { trophy } />;
        }) }
      </ul>
    </>
  );
};

interface GamePanelProps {
  /** Why the last refresh failed, while the game it read before is shown. */
  error: string | null;
  game:  GameDetail | null;
}
