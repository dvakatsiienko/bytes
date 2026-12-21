import { motion } from 'motion/react';
import { cva } from 'cva';

import type { ResidencyLayer } from '../data';

export const ContextResidency = (props: ContextResidencyProps) => {
  const layerListJSX = props.layers.map((layer, index) => {
    const itemListJSX = layer.items.map((item) => {
      return (
        <li key = { item } className = { itemCva({ tier: layer.tier }) }>
          { item }
        </li>
      );
    });

    return (
      <motion.div
        key = { layer.tier }
        animate = {{ opacity: 1, y: 0 }}
        className = { bandCva({ tier: layer.tier }) }
        initial = {{ opacity: 0, y: 10 }}
        transition = {{ delay: index * 0.1, duration: 0.35 }}>
        <div className = 'flex items-baseline justify-between gap-3'>
          <p className = 'font-display text-base font-semibold tracking-tight'>
            { layer.title }
          </p>
          <p className = 'font-mono text-[0.6rem] tracking-[0.15em] text-muted-foreground uppercase'>
            { layer.cost }
          </p>
        </div>

        <p className = 'mt-0.5 font-mono text-[0.65rem] text-muted-foreground'>
          { layer.when }
        </p>

        <ul className = 'mt-3 flex flex-wrap gap-1.5'>{ itemListJSX }</ul>
      </motion.div>
    );
  });

  return (
    <section aria-label = 'context residency hierarchy'>
      <p className = 'font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase'>
        context residency hierarchy
      </p>
      <p className = 'mt-1 text-sm text-muted-foreground'>
        what sits in an agent's context, and when it gets there.
      </p>

      <div className = 'mt-4 grid gap-2'>{ layerListJSX }</div>

      <div className = 'mt-5 grid gap-4 sm:grid-cols-2'>
        <div className = 'rounded-lg border border-dashed p-4'>
          <p className = 'font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase'>
            listing budget · cc only
          </p>
          <p className = 'mt-2 text-sm'>
            the skill listing has a ceiling. past it, descriptions{ ' ' }
            <span className = 'text-amber'>truncate</span>, then whole entries get{ ' ' }
            <span className = 'text-amber'>dropped</span> — least-used first.
          </p>
          <div className = 'mt-3 flex items-end gap-1'>
            { BUDGET_BAR_LIST.map((bar) => {
              return (
                <motion.span
                  key = { bar.key }
                  animate = {{ opacity: 1 }}
                  className = { budgetCva({ fate: bar.fate }) }
                  initial = {{ opacity: 0 }}
                  transition = {{ delay: 0.4 + bar.key * 0.03, duration: 0.3 }}
                />
              );
            }) }
          </div>
          <p className = 'mt-2 font-mono text-[0.6rem] text-muted-foreground'>
            kept · truncated · dropped →
          </p>
        </div>

        <div className = 'rounded-lg border border-dashed p-4'>
          <p className = 'font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase'>
            precedence
          </p>

          <div className = 'mt-3 grid gap-3'>
            { PRECEDENCE_LIST.map((rule) => {
              return (
                <div key = { rule.label }>
                  <p className = 'font-mono text-[0.6rem] tracking-[0.15em] text-muted-foreground uppercase'>
                    { rule.label }
                  </p>
                  <p className = 'mt-1 font-mono text-sm'>
                    { rule.chain.map((step, stepIndex) => {
                      return (
                        <span key = { step }>
                          { stepIndex > 0 ? (
                            <span className = 'mx-1.5 text-mist'>&gt;</span>
                          ) : null }
                          <span
                            className = {
                              stepIndex === 0 ? 'text-cobalt' : 'text-ink/70'
                            }>
                            { step }
                          </span>
                        </span>
                      );
                    }) }
                  </p>
                </div>
              );
            }) }
          </div>
        </div>
      </div>
    </section>
  );
};

const BUDGET_BAR_LIST = Array.from({ length: 24 }, (_, key) => {
  if (key < 14) {
    return { fate: 'kept', key } as const;
  }
  if (key < 19) {
    return { fate: 'truncated', key } as const;
  }

  return { fate: 'dropped', key } as const;
});

const PRECEDENCE_LIST = [
  {
    chain: [ 'leaf claude.md', 'root claude.md' ],
    label: 'instructions — nearest wins',
  },
  {
    chain: [ 'enterprise', 'personal', 'project' ],
    label: 'skills — outermost wins',
  },
] as const;

const bandCva = cva({
  base:     'rounded-lg border p-4',
  variants: {
    tier: {
      'always-resident': 'border-cobalt/40 bg-cobalt/[0.05]',
      'on-demand':       'border-dashed',
      'on-invoke':       'border-amber/40 bg-amber/[0.04]',
    },
  },
});

const itemCva = cva({
  base:     'rounded px-2 py-1 font-mono text-[0.7rem]',
  variants: {
    tier: {
      'always-resident': 'bg-cobalt/10 text-cobalt',
      'on-demand':       'border border-mist text-muted-foreground',
      'on-invoke':       'bg-amber/15 text-amber',
    },
  },
});

const budgetCva = cva({
  base:     'w-2 rounded-[1px]',
  variants: {
    fate: {
      dropped:   'h-2 bg-mist/40',
      kept:      'h-6 bg-cobalt',
      truncated: 'h-4 bg-amber',
    },
  },
});

interface ContextResidencyProps {
  layers: readonly ResidencyLayer[];
}
