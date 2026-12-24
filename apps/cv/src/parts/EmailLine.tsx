'use client';

import { useRef } from 'react';

import { CopiedIcon } from './CopiedIcon';
import { useIsHotkeysOn } from './Hotkeys';
import { MailIcon, RefusedIcon } from './icons';
import { useCopy } from './use-copy';

/** the email on the cv: a press writes to him, `E` copies it and the envelope says so */
export const EmailLine = (props: EmailLineProps) => {
  const { copy, copyText } = useCopy();
  const isOn = useIsHotkeysOn();
  const linkRef = useRef<HTMLAnchorElement>(null);

  const handleRefused = () => {
    if (linkRef.current) getSelection()?.selectAllChildren(linkRef.current);
  };

  return (
    <li className = 'part-address-line' data-copy = { copy }>
      <a
        ref = { linkRef }
        href = { `mailto:${ props.email }` }
        title = { isOn ? 'E copies the address' : undefined }>
        { props.email }
      </a>
      { copy === 'rest' && <MailIcon /> }
      { copy === 'copied' && <CopiedIcon /> }
      { copy === 'refused' && <RefusedIcon /> }
      { /* what the hotkey presses; a pointer has the link */ }
      <button
        hidden
        aria-keyshortcuts = 'E'
        aria-label = 'Copy the email address'
        type = 'button'
        onClick = { () => void copyText(props.email, handleRefused) }
      />
      <span aria-live = 'polite' className = 'sr-only'>
        { copy === 'copied' && 'Email address copied' }
        { copy === 'refused' && 'Copy failed, the email address is selected' }
      </span>
    </li>
  );
};

interface EmailLineProps {
  email: string;
}
