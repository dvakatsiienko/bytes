'use client';

import { memo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@ui/kit/lib/utils';
import type { UIMessage as TMessage } from 'ai';
import equal from 'fast-deep-equal';
import { ChevronDownIcon, ChevronUpIcon, SparklesIcon } from 'lucide-react';
import dynamic from 'next/dynamic';

import { SpinnerSvg } from '@/components/svg/SpinnerIcon';

const Markdown = dynamic(
  () => import('./Markdown').then((mod) => mod.Markdown),
  { ssr: false },
);

const AnimatedBorder = (props: React.PropsWithChildren) => {
  return (
    <div className = 'relative size-8'>
      <div className = 'absolute inset-0 rounded-full border-2 border-primary' />
      <div className = 'absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-(--gray-1) dark:border-t-(--gray-2)' />
      <div className = 'absolute inset-0 flex items-center justify-center'>
        { props.children }
      </div>
    </div>
  );
};

function MessageReasoningPart({
  part,
  isReasoning,
}: MessageReasoningPartProps) {
  const [ isExpanded, setIsExpanded ] = useState(false);

  const variants = {
    collapsed: {
      height:       0,
      marginBottom: 0,
      marginTop:    0,
      opacity:      0,
    },
    expanded: {
      height:       'auto',
      marginBottom: 0,
      marginTop:    '1rem',
      opacity:      1,
    },
  };

  return (
    <div className = 'mb-0 flex flex-col'>
      { isReasoning && (
        <div className = 'flex flex-row items-center gap-2'>
          <div className = 'text-sm font-medium'>Reasoning...</div>
          <div className = 'animate-spin'>
            <SpinnerSvg />
          </div>
        </div>
      ) }
      { !isReasoning && (
        <div className = 'flex flex-row items-center gap-2'>
          <div className = 'text-sm font-medium'>Reasoned for a few seconds</div>
          <button
            type = 'button'
            className = { cn(
              'cursor-pointer rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-800',
              { 'bg-zinc-200 dark:bg-zinc-800': isExpanded },
            ) }
            onClick = { () => {
              setIsExpanded(!isExpanded);
            } }>
            { isExpanded ? (
              <ChevronDownIcon className = 'h-4 w-4' />
            ) : (
              <ChevronUpIcon className = 'h-4 w-4' />
            ) }
          </button>
        </div>
      ) }
      <AnimatePresence initial = { false }>
        { isExpanded && (
          <motion.div
            key = 'reasoning'
            animate = 'expanded'
            className = 'flex flex-col gap-4 border-l pl-3 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400'
            exit = 'collapsed'
            initial = 'collapsed'
            transition = {{ duration: 0.2, ease: 'easeInOut' }}
            variants = { variants }>
            { /* ReasoningUIPart in v5 exposes a single text field; details are not part of the public type. */ }
            <Markdown>{ part.text }</Markdown>
          </motion.div>
        ) }
      </AnimatePresence>
    </div>
  );
}

const MessagePreview = ({
  message,
  isLatestMessage,
  status,
}: MessagePreviewProps) => {
  const messegePartListJSX = message.parts.map(
    (part: MessagePart, i: number) => {
      if (part.type === 'text') {
        return (
          <motion.div
            // message parts render in stable order
            // oxlint-disable-next-line react/no-array-index-key
            key = { `message-${ message.id }-part-${ i }` }
            animate = {{ opacity: 1, y: 0 }}
            className = 'flex w-full flex-row items-start gap-2 pb-4'
            initial = {{ opacity: 0, y: 5 }}>
            <div
              className = { cn('flex flex-col gap-4 px-3 py-2', {
                'rounded-tl-xl rounded-tr-xl rounded-bl-xl bg-primary brand:bg-primary text-primary-foreground':
                  message.role === 'user',
              }) }>
              <Markdown>{ part.text }</Markdown>
            </div>
          </motion.div>
        );
      }

      if (part.type === 'reasoning') {
        return (
          <MessageReasoningPart
            // message parts render in stable order
            // oxlint-disable-next-line react/no-array-index-key
            key = { `message-${ message.id }-${ i }` }
            part = { part as ReasoningUIPart }
            isReasoning = {
              !!(
                status === 'streaming' &&
                isLatestMessage &&
                i === message.parts.length - 1
              )
            }
          />
        );
      }

      return null;
    },
  );

  return (
    <AnimatePresence key = { message.id }>
      <motion.div
        key = { `message-${ message.id }` }
        animate = {{ opacity: 1, y: 0 }}
        className = 'group/message mx-auto w-full px-4'
        data-role = { message.role }
        initial = {{ opacity: 0, y: 5 }}>
        <div
          className = { cn(
            'flex w-full gap-4 group-data-[role=user]/message:ml-auto group-data-[role=user]/message:max-w-2xl',
            'group-data-[role=user]/message:w-fit',
          ) }>
          { message.role === 'assistant' && (
            <div className = 'bg-background-2 ring-border-main mt-1 flex size-8 shrink-0 items-center justify-center rounded-full ring-1'>
              <div className = ''>
                { isLatestMessage && status === 'streaming' && (
                  <AnimatedBorder>
                    <SparklesIcon size = { 14 } />
                  </AnimatedBorder>
                ) }

                { (!isLatestMessage || status === 'ready') && (
                  <SparklesIcon size = { 14 } />
                ) }
              </div>
            </div>
          ) }

          <div className = 'flex w-full flex-col space-y-4'>
            { messegePartListJSX }
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

export const Message = memo(MessagePreview, (prevProps, nextProps) => {
  if (prevProps.status !== nextProps.status) return false;
  if (!equal(prevProps.message.parts, nextProps.message.parts)) return false;

  return true;
});

interface MessagePreviewProps {
  isLatestMessage: boolean;
  message:         TMessage;
  status:          'error' | 'submitted' | 'streaming' | 'ready';
}
type MessagePart = NonNullable<TMessage[ 'parts' ]>[ number ];
type ReasoningUIPart = Extract<MessagePart, { type: 'reasoning' }>;

interface MessageReasoningPartProps {
  isReasoning: boolean;
  part:        ReasoningUIPart;
}
