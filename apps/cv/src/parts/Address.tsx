'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { CopiedIcon } from './CopiedIcon';
import { useIsHotkeysOn } from './Hotkeys';
import { CopyIcon, RefusedIcon } from './icons';
import { useCopy } from './use-copy';

/** one address of dima's: a press opens it, the small button copies it */
export const Address = (props: AddressProps) => {
  const { copy, copyText } = useCopy();
  const isOn = useIsHotkeysOn();
  const wordsRef = useRef<HTMLSpanElement>(null);
  const addressRef = useRef<HTMLSpanElement>(null);
  const [ isRefused, setIsRefused ] = useState(false);

  // the browser refused: the address is selected, ready for the keyboard, and never the name that stands for it
  const handleRefused = () => {
    flushSync(() => setIsRefused(true));
    const address = addressRef.current ?? wordsRef.current;
    if (address) getSelection()?.selectAllChildren(address);
  };
  // once more than it is selected, or nothing, it goes, or a copy of the whole page would hold it beside the name
  useEffect(() => {
    if (!isRefused) return;
    const handleChange = () => {
      const address = addressRef.current;
      const selection = getSelection();
      if (
        address &&
        !(
          address.contains(selection?.anchorNode ?? null) &&
          address.contains(selection?.focusNode ?? null)
        )
      )
        setIsRefused(false);
    };
    document.addEventListener('selectionchange', handleChange);

    return () => {
      document.removeEventListener('selectionchange', handleChange);
      // the page he leaves is kept, hidden and deaf to what he selects then
      setIsRefused(false);
    };
  }, [ isRefused ]);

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
        <span ref = { wordsRef } className = 'part-address-words'>
          { props.words }
        </span>
      </a>
      { isRefused && props.words !== props.copies && (
        <span ref = { addressRef } aria-hidden className = 'sr-only'>
          { props.copies }
        </span>
      ) }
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
  words:   ReactNode;
}
