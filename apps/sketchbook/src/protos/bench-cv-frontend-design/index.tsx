import { motion, useReducedMotion } from 'motion/react';

import {
  cover,
  linkList,
  person,
  projectList,
  toolGroupList,
} from '../_cv-data';
import { ledgerList } from './data';
import './theme.css';

export const protoMeta = {
  question: 'cv via frontend-design',
  title:    'cv · frontend-design',
};

export const Proto = () => {
  const reduceMotion = useReducedMotion();

  const ledgerListJSX = ledgerList.map((row, index) => {
    return (
      <motion.div
        key = { row.label }
        animate = {{ opacity: 1, y: 0 }}
        className = 'grid grid-cols-[6.5rem_1fr] gap-x-3 border-t border-(--fd-rail-rule) py-2.5 first:border-t-0'
        initial = { reduceMotion ? false : { opacity: 0, y: 6 } }
        transition = {{ delay: 0.12 + index * 0.05, duration: 0.3 }}>
        <dt className = 'text-sm text-(--fd-rail-dim)'>{ row.label }</dt>
        <dd className = 'text-sm text-(--fd-rail-ink)'>{ row.value }</dd>
      </motion.div>
    );
  });

  const linkListJSX = linkList.map((link) => {
    return (
      <li key = { link.label }>
        <a
          className = 'cursor-pointer text-sm text-(--fd-rail-ink) underline decoration-(--fd-rail-rule) underline-offset-4 hover:decoration-(--fd-ice)'
          href = { link.href }
          rel = 'noreferrer'
          target = '_blank'>
          { link.label }
        </a>
      </li>
    );
  });

  const projectListJSX = projectList.map((project) => {
    const isGap = project.role === 'gap';

    return (
      <li
        key = { project.dates }
        className = 'grid gap-x-8 gap-y-1 border-t border-(--fd-stone) py-6 md:grid-cols-[9rem_1fr]'>
        <p className = 'text-sm leading-6 text-(--fd-dim)'>{ project.dates }</p>
        { isGap ? (
          <p className = 'leading-6 text-(--fd-dim) italic'>
            { project.description }
          </p>
        ) : (
          <div className = 'max-w-[62ch]'>
            <p className = 'text-base leading-6'>
              <a
                className = 'cursor-pointer font-medium underline decoration-(--fd-stone) underline-offset-4 hover:decoration-(--fd-moss)'
                href = { project.href }
                rel = 'noreferrer'
                target = '_blank'>
                { project.employer }
              </a>
            </p>
            <p className = 'text-sm leading-6 text-(--fd-dim)'>{ project.role }</p>
            <p className = 'mt-2 text-[0.9375rem] leading-6 text-(--fd-ink)'>
              { project.description }
            </p>
          </div>
        ) }
      </li>
    );
  });

  const toolGroupListJSX = toolGroupList.map((group) => {
    return (
      <div
        key = { group.name }
        className = 'grid grid-cols-[6.5rem_1fr] gap-x-4 border-t border-(--fd-stone) py-3'>
        <dt className = 'text-sm leading-6 text-(--fd-dim)'>{ group.name }</dt>
        <dd className = 'text-sm leading-6'>{ group.toolList.join(', ') }</dd>
      </div>
    );
  });

  return (
    <div className = 'min-h-screen lg:grid lg:grid-cols-[21rem_1fr]'>
      <aside className = 'bg-(--fd-rail) px-6 py-10 text-(--fd-rail-ink) lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:px-8 lg:py-12'>
        <h1 className = 'font-(family-name:--fd-display) text-[2.5rem] leading-[1.02] tracking-tight lg:text-5xl'>
          { person.name }
        </h1>
        <p className = 'mt-3 text-base leading-6 text-(--fd-rail-dim)'>
          { person.role }
        </p>

        <dl className = 'mt-10'>{ ledgerListJSX }</dl>

        <ul className = 'mt-10 flex flex-wrap gap-x-5 gap-y-2'>{ linkListJSX }</ul>
      </aside>

      <div className = 'px-6 py-12 lg:px-16 lg:py-20'>
        <section className = 'max-w-[62ch]'>
          <h2 className = 'font-(family-name:--fd-display) text-[2.25rem] leading-[1.05] tracking-tight italic lg:text-[3.5rem]'>
            { cover.greeting }
          </h2>
          <p className = 'mt-8 text-[1.0625rem] leading-7'>{ cover.intro }</p>
          <p className = 'mt-5 text-[1.0625rem] leading-7'>{ cover.lookingFor }</p>
          <p className = 'mt-5 text-[1.0625rem] leading-7'>
            { cover.sideProject.text }{ ' ' }
            <a
              className = 'cursor-pointer font-medium text-(--fd-moss) underline decoration-(--fd-moss)/40 underline-offset-4 hover:decoration-(--fd-moss)'
              href = { cover.sideProject.href }
              rel = 'noreferrer'
              target = '_blank'>
              { cover.sideProject.label }
            </a>
          </p>
        </section>

        <section className = 'mt-20'>
          <h2 className = 'mb-6 font-(family-name:--fd-display) text-3xl leading-none tracking-tight'>
            Work
          </h2>
          <ul className = 'border-b border-(--fd-stone)'>{ projectListJSX }</ul>
        </section>

        <section className = 'mt-20 max-w-[62ch]'>
          <h2 className = 'mb-6 font-(family-name:--fd-display) text-3xl leading-none tracking-tight'>
            Tools
          </h2>
          <dl className = 'border-b border-(--fd-stone)'>{ toolGroupListJSX }</dl>
        </section>

        <footer className = 'mt-20 text-sm leading-6 text-(--fd-dim)'>
          <a
            className = 'cursor-pointer underline decoration-(--fd-stone) underline-offset-4 hover:decoration-(--fd-moss)'
            href = { `mailto:${ person.email }` }>
            { person.email }
          </a>
        </footer>
      </div>
    </div>
  );
};
