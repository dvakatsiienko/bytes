import { useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@ui/kit/components/button';
import { cn } from '@ui/kit/lib/utils';
import type { UIMessage as TMessage } from 'ai';

import { useScrollToBottom } from '@/hooks/useScrollToBottom';

import { Message } from './Message';

// TODO review and simplify messages
export const MessageList = (props: MessageListProps) => {
  const [ containerRef, endRef ] = useScrollToBottom<
    HTMLUListElement,
    HTMLDivElement
  >();

  // ? store isChatInit in ref to ensure init invokes only once
  const isChatInitRef = useRef(false);

  const promptSuggestionListJSX = promptSuggestionList.map((msg) => (
    <Button
      key = { msg.text + msg.emoji }
      onClick = { () => {
        if (isChatInitRef.current) return;

        isChatInitRef.current = true;

        props.sendPromptSuggestion(msg.text);
        containerRef.current?.scrollTo({ behavior: 'smooth', top: 0 });
      } }>
      { msg.emoji } { msg.text }
    </Button>
  ));

  const messageListJSX = props.messages.map((message, i) => (
    <Message
      key = { message.id }
      isLatestMessage = { i === props.messages.length - 1 }
      message = { message }
      status = { props.status }
    />
  ));

  return (
    <section
      ref = { containerRef }
      // TODO connect croll-area
      className = { cn(
        'grid overflow-y-auto py-8',
        'scrollbar-thin scrollbar-thumb-(--accent-6) [grid-area:chat]',
        props.className,
        {
          'auto-rows-max':     props.messages.length,
          'grid-rows-[1fr_0]': !props.messages.length,
        },
      ) }>
      <AnimatePresence mode = 'popLayout'>
        { !(isChatInitRef.current || messageListJSX.length) && (
          <motion.div
            key = 'empty'
            className = 'mx-auto grid w-full max-w-sm place-content-center gap-4 self-center justify-self-center text-balance'
            exit = {{ opacity: 0 }}>
            <h2 className = 'text-xl font-semibold sm:text-2xl'>
              👽 Welcome to X-COM Chat
            </h2>
            <p className = 'text-lg'>
              Here you can chat with friends. Each friend has its own
              personality and unique quirks.
            </p>
            <p className = 'font flex font-semibold'>
              Start chatting with { props.selectedFriendName }
            </p>
            { promptSuggestionListJSX }
          </motion.div>
        ) }
        { !!messageListJSX.length && messageListJSX }
      </AnimatePresence>
      <div ref = { endRef } className = 'h-0' />
    </section>
  );
};

const promptSuggestionList = [
  { emoji: '🤔', text: 'Tell me about yourself.' },
  { emoji: '💭', text: "Hi! What's on your mind?" },
  { emoji: '😅', text: 'Tell me some fun fact.' },
];

interface MessageListProps {
  className?:           string;
  messages:             TMessage[];
  selectedFriendName:   string;
  sendPromptSuggestion: (text: string) => void;
  status:               'error' | 'submitted' | 'streaming' | 'ready';
}
