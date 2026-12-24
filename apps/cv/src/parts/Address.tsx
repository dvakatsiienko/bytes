'use client';

import type { ReactNode } from 'react';
import { useRef } from 'react';

import { CopiedIcon } from './CopiedIcon';
import { useIsHotkeysOn } from './Hotkeys';
import { CopyIcon, RefusedIcon } from './icons';
import { useCopy } from './use-copy';

/** one address of dima's: a press opens it, the small button copies it */
export const Address = (props: AddressProps) => {
  const { copy, copyText } = useCopy();
  const isOn = useIsHotkeysOn();
  const wordsRef = useRef<HTMLSpanElement>(null);

  // the browser refused: the address is selected, ready for the keyboard
  const handleRefused = () => {
    if (wordsRef.current) getSelection()?.selectAllChildren(wordsRef.current);
  };
  const said = {
    copied:  `${ props.label } address copied`,
    refused: `Copy failed, the ${ props.label } address is selected`,
    rest:    '',
  }[ copy ];
  const hint = `Copy the ${ props.label === 'Email' ? 'email' : props.label } address`;

  return (
    <div className = 'part-address' data-copy = { copy } data-look = { props.look }>
      <a
        href = { props.href }
        { ...(props.href.startsWith('http') && {
          rel:    'noopener',
          target: '_blank',
        }) }>
        { props.icon }
        <span ref = { wordsRef }>{ props.words }</span>
      </a>
      <button
        aria-keyshortcuts = { props.hotkey }
        aria-label = { hint }
        className = 'noscript:hidden'
        title = { props.hotkey && isOn ? `${ hint } (${ props.hotkey })` : hint }
        type = 'button'
        onClick = { () => void copyText(props.copies, handleRefused) }>
        { copy === 'rest' && <CopyIcon /> }
        { copy === 'copied' && <CopiedIcon /> }
        { copy === 'refused' && <RefusedIcon /> }
      </button>
      <span aria-live = 'polite' className = 'sr-only'>
        { said }
      </span>
    </div>
  );
};

interface AddressProps {
  copies:  string;
  hotkey?: string;
  href:    string;
  icon:    ReactNode;
  label:   string;
  look?:   'red';
  words:   string;
}
