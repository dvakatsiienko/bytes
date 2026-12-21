import { useState } from 'react';

import { type Memory, memoryList } from './data';
import { backlinkCount, edgeList, poolStats } from './derive';
import { ThemeScope } from './theme-scope';

const holderVar: Record<Memory[ 'type' ], string> = {
  feedback:  'var(--holder-feedback)',
  project:   'var(--holder-project)',
  reference: 'var(--holder-reference)',
  unknown:   'var(--etch)',
  user:      'var(--holder-user)',
};

const bayOrder: Memory[ 'type' ][] = [ 'feedback', 'project', 'reference', 'user' ];

export const VariantSkill = () => {
  const [ pinned, setPinned ] = useState<string | null>(null);
  const [ hovered, setHovered ] = useState<string | null>(null);
  const focus = hovered ?? pinned;
  const focusType = memoryList.find((memory) => {
    return memory.name === focus;
  })?.type;

  const isLinked = (name: string) => {
    if (!focus || name === focus) return false;

    return edgeList.some((edge) => {
      return (
        (edge.source === focus && edge.target === name) ||
        (edge.target === focus && edge.source === name)
      );
    });
  };

  return (
    <ThemeScope initialMode = 'light' theme = 'memory-viz-b'>
      <div style = {{ fontFamily: 'var(--font-strip)' }}>
        <TowerBlock />
        <div className = 'mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'>
          <div className = 'grid content-start gap-5'>
            { bayOrder.map((type) => {
              const bayList = memoryList.filter((memory) => {
                return memory.type === type;
              });
              if (bayList.length === 0) return null;

              return (
                <Bay
                  key = { type }
                  focus = { focus }
                  focusType = { focusType }
                  isLinked = { isLinked }
                  list = { bayList }
                  pinned = { pinned }
                  type = { type }
                  onHover = { setHovered }
                  onPin = { setPinned }
                />
              );
            }) }
          </div>
          <DetailPanel focusName = { focus } />
        </div>
      </div>
    </ThemeScope>
  );
};

/* Parts */
const TowerBlock = () => {
  const cellList = [
    { label: 'strips racked', value: poolStats.memories },
    { label: 'cross-refs', value: poolStats.links },
    { label: 'broken refs', value: poolStats.danglingLinks },
    {
      label: 'index cover',
      value: `${ Math.round((poolStats.indexed / poolStats.memories) * 100) }%`,
    },
  ];

  return (
    <div className = 'flex flex-wrap items-stretch justify-between gap-4 border-y-2 py-4'>
      <div>
        <p className = 'font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground uppercase'>
          standing orders · memory pool
        </p>
        <p
          className = 'text-4xl leading-none font-bold tracking-tight uppercase'
          style = {{ fontStretch: '75%' }}>
          dpatch control
        </p>
      </div>
      <div className = 'flex gap-6'>
        { cellList.map((cell) => {
          return (
            <div key = { cell.label } className = 'text-right'>
              <p className = 'font-mono text-2xl leading-none font-bold'>
                { cell.value }
              </p>
              <p className = 'mt-1 font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase'>
                { cell.label }
              </p>
            </div>
          );
        }) }
      </div>
    </div>
  );
};

const Bay = (props: BayProps) => {
  return (
    <section>
      <p className = 'mb-2 flex items-center gap-2 font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground uppercase'>
        <span
          className = 'inline-block h-3 w-1.5'
          style = {{ background: holderVar[ props.type ] }}
        />
        { props.type } bay · { props.list.length }
      </p>
      <div className = 'grid gap-1'>
        { props.list.map((memory) => {
          const isFocus = props.focus === memory.name;
          const linked = props.isLinked(memory.name);
          const faded = props.focus && !isFocus && !linked;
          const hasDangling = memory.links.some((target) => {
            return !memoryList.some((other) => {
              return other.name === target;
            });
          });

          return (
            <button
              key = { memory.name }
              className = 'group flex w-full items-stretch text-left transition-all duration-200'
              type = 'button'
              style = {{
                opacity:   faded ? 0.3 : 1,
                transform: isFocus ? 'translateX(10px)' : undefined,
              }}
              onClick = { () => {
                props.onPin(props.pinned === memory.name ? null : memory.name);
              } }
              onMouseEnter = { () => {
                props.onHover(memory.name);
              } }
              onMouseLeave = { () => {
                props.onHover(null);
              } }>
              <span
                className = 'w-2 shrink-0'
                style = {{ background: holderVar[ memory.type ] }}
              />
              <span
                className = 'flex min-w-0 flex-1 items-center gap-3 border border-l-0 bg-card px-3 py-1.5'
                style = {{
                  borderColor: isFocus ? 'var(--marking)' : undefined,
                  boxShadow:
                    linked && props.focusType
                      ? `inset 0 0 0 2px ${ holderVar[ props.focusType ] }`
                      : undefined,
                }}>
                <span
                  className = 'truncate text-sm font-semibold tracking-wide uppercase'
                  style = {{ fontStretch: '80%' }}>
                  { memory.name.replaceAll('-', ' ') }
                </span>
                { linked && props.focusType ? (
                  <span
                    className = 'shrink-0 font-mono text-[0.6rem] uppercase'
                    style = {{ color: holderVar[ props.focusType ] }}>
                    ↔ linked
                  </span>
                ) : null }
                { hasDangling ? (
                  <span
                    className = 'shrink-0 font-mono text-[0.6rem] uppercase'
                    style = {{ color: 'var(--alarm)' }}>
                    ⚠ ref
                  </span>
                ) : null }
                <span className = 'ml-auto shrink-0 font-mono text-[0.65rem] text-muted-foreground'>
                  { memory.links.length }↗ { backlinkCount(memory.name) }↙ ·{ ' ' }
                  { memory.modified.slice(5) }
                </span>
              </span>
            </button>
          );
        }) }
      </div>
    </section>
  );
};

const DetailPanel = (props: { focusName: string | null }) => {
  const memory = memoryList.find((candidate) => {
    return candidate.name === props.focusName;
  });

  if (!memory) {
    return (
      <aside className = 'border-2 border-dashed p-6 font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase'>
        hover or pin a strip
        <br />
        to read its order
      </aside>
    );
  }

  const outLinks = memory.links.map((target) => {
    return {
      exists: memoryList.some((other) => {
        return other.name === target;
      }),
      target,
    };
  });
  const inLinks = edgeList.filter((edge) => {
    return edge.target === memory.name;
  });

  return (
    <aside className = 'h-fit border-2 bg-card'>
      <div
        className = 'px-5 py-4'
        style = {{ borderTop: `6px solid ${ holderVar[ memory.type ] }` }}>
        <p className = 'font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground uppercase'>
          { memory.type } · { memory.modified } · { memory.body } words
        </p>
        <p
          className = 'mt-1 text-2xl leading-tight font-bold uppercase'
          style = {{ fontStretch: '75%' }}>
          { memory.name.replaceAll('-', ' ') }
        </p>
        <p className = 'mt-3 text-sm leading-relaxed'>{ memory.description }</p>
      </div>

      <div className = 'border-t px-5 py-4'>
        <p className = 'font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground uppercase'>
          refs out · { outLinks.length }
        </p>
        { outLinks.map((link) => {
          return (
            <p key = { link.target } className = 'mt-1.5 font-mono text-xs'>
              { link.exists ? '↗' : '⚠' } { link.target }
              { link.exists ? null : (
                <span style = {{ color: 'var(--alarm)' }}> — no such strip</span>
              ) }
            </p>
          );
        }) }
        { outLinks.length === 0 ? (
          <p className = 'mt-1.5 font-mono text-xs text-muted-foreground'>none</p>
        ) : null }
      </div>

      <div className = 'border-t px-5 py-4'>
        <p className = 'font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground uppercase'>
          refs in · { inLinks.length }
        </p>
        { inLinks.map((edge) => {
          return (
            <p key = { edge.source } className = 'mt-1.5 font-mono text-xs'>
              ↙ { edge.source }
            </p>
          );
        }) }
        { inLinks.length === 0 ? (
          <p className = 'mt-1.5 font-mono text-xs text-muted-foreground'>none</p>
        ) : null }
      </div>
    </aside>
  );
};

interface BayProps {
  focus:     string | null;
  focusType: Memory[ 'type' ] | undefined;
  isLinked:  (name: string) => boolean;
  list:      Memory[];
  onHover:   (name: string | null) => void;
  onPin:     (name: string | null) => void;
  pinned:    string | null;
  type:      Memory[ 'type' ];
}
