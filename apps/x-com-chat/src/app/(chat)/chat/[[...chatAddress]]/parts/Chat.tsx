'use client';

import { useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { Button } from '@ui/kit/components/button';
import { cn } from '@ui/kit/lib/utils';
import useEventListener from '@use-it/event-listener';
import { createIdGenerator, DefaultChatTransport, type UIMessage } from 'ai';
import { useMutation } from 'convex/react';
import { useSetAtom } from 'jotai';
import { Info } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { Select } from '@/components/Select';
import { SpinnerSvg } from '@/components/svg/SpinnerIcon';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import { selectedChatIdAtom, selectedFriendIdAtom } from '@/lib/atoms';

import { MessageList } from './MessageList';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { useChatHistoryQuery } from '@/queries/chat';

export const Chat = (props: ChatProps) => {
  const router = useRouter();

  const setSelectedFriendId = useSetAtom(selectedFriendIdAtom);
  const setSelectedChatId = useSetAtom(selectedChatIdAtom);

  useEffect(() => {
    setSelectedFriendId(props.friendId);
    setSelectedChatId(props.chatId);
  }, [ props.friendId, props.chatId, setSelectedFriendId, setSelectedChatId ]);

  const { chatHistoryQuery = props.initialMessages } = useChatHistoryQuery(
    props.chatId,
  );

  const [ input, setInput ] = useState('');

  const { messages, setMessages, status, error, sendMessage, stop } = useChat({
    generateId: createIdGenerator({
      // ? ids format for user messages
      prefix: 'msgc',
      size:   16,
    }),
    id:        props.chatId,
    messages:  chatHistoryQuery,
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  // useChat only reads its `messages` option at instance creation — adopt
  // later Convex writes (other tab, post-stream persistence) when they extend
  // the local transcript and nothing is in flight
  useEffect(() => {
    if (status === 'streaming' || status === 'submitted') return;
    if (chatHistoryQuery.length > messages.length) {
      setMessages(chatHistoryQuery);
    }
  }, [ chatHistoryQuery, messages.length, setMessages, status ]);

  const isLoading = status === 'streaming' || status === 'submitted';

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEventListener('keydown', (e: KeyboardEvent) => {
    if (e.metaKey && e.key === 'Enter') {
      e.preventDefault();
      if (input.trim() && !isLoading) {
        formRef.current?.requestSubmit();
      }
    }
  });

  const getChatByFriend = useMutation(api.chat.getChatByFriend);

  const selectFriend = async (selectedFriendId: string) => {
    if (selectedFriendId) {
      let { chatId } = props;

      if (props.friendId !== selectedFriendId) {
        const chatByFriendId = await getChatByFriend({
          chatId:   props.chatId,
          friendId: selectedFriendId,
        });

        if (chatByFriendId) chatId = chatByFriendId;
      }

      const url = `/chat/${ chatId }/${ selectedFriendId }` as Route;

      setSelectedFriendId(selectedFriendId);
      setSelectedChatId(chatId);
      router.prefetch(url);
      router.push(url);
    }
  };

  const sendPromptSuggestion = (value: string) => {
    setInput(value);
    textareaRef.current?.focus();
    setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  const friendOptionList = props.friendList.map((friend) => ({
    label: friend.name,
    value: friend._id,
  }));

  const selectedFriend = props.friendList.find(
    (friend) => friend._id === props.friendId,
  );

  return (
    <>
      <MessageList
        key = { props.chatId }
        messages = { messages }
        selectedFriendName = { selectedFriend?.name ?? '' }
        sendPromptSuggestion = { sendPromptSuggestion }
        status = { status }
      />

      { error && (
        <div className = 'mx-auto w-full px-4 py-2 text-sm text-destructive'>
          ⚠️ { error.message }
        </div>
      ) }

      { /* TODO extract to a component */ }
      <form
        ref = { formRef }
        className = 'sticky bottom-(--layout-offset) mx-auto grid w-full [grid-area:textarea]'
        onSubmit = { (e) => {
          e.preventDefault();
          if (input.trim()) {
            sendMessage({
              parts: [{ text: input, type: 'text' }],
              role:  'user',
            });
            setInput('');
          }
        } }>
        <Textarea
          ref = { textareaRef }
          name = 'chat-textarea'
          placeholder = 'To chat...'
          value = { input }
          onChange = { (e) => setInput(e.target.value) }
          onKeyDown = { (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (input.trim() && !isLoading) {
                // @ts-expect-error todo fix it later
                const form = e.target.closest('form');

                // todo check if requestSubmit is needed
                if (form) form.requestSubmit();
              }
            }
          } }
        />

        <Tooltip>
          <TooltipTrigger
            className = { cn(
              'absolute top-0 right-0 hidden size-8 place-items-center md:grid',
              'rounded-tr-md rounded-bl-md bg-transparent',
            ) }>
            <Info size = { 15 } />
          </TooltipTrigger>

          <TooltipContent
            className = { cn(
              'grid grid-cols-[auto_1fr] gap-x-4 gap-y-1',
              'shadow-[hsl(206_22%_7%_/_35%)_0px_10px_38px_-10px,_hsl(206_22%_7%_/_20%)_0px_10px_20px_-15px]',
            ) }>
            <span className = 'col-span-2 mb-2 font-bold'>
              Keyboard shortcuts
            </span>
            { keyboradChortcutList.map((item) => (
              <KeyboardShortcutItem key = { item.shortcut } { ...item } />
            )) }
          </TooltipContent>
        </Tooltip>

        <Select
          isLoading = { isLoading }
          label = 'Select Friend'
          name = 'select-friend'
          options = { friendOptionList }
          value = { selectedFriend?._id ?? '' }
          classNameTrigger = { cn(
            'absolute bottom-0 left-0',
            'gird min-w-25 grid-flow-col justify-start gap-1 px-2 text-sm leading-none md:px-2',
            'border border-border',
            'brand:bg-primary brand:text-primary-foreground',
          ) }
          onValueChange = { selectFriend }
        />

        <Button
          type = { isLoading ? 'button' : 'submit' }
          variant = 'default'
          className = { cn(
            'absolute right-0 bottom-0 min-w-30',
            'rounded-tr-none rounded-bl-none text-sm',
            'border border-border border-solid',
          ) }
          onClick = { isLoading ? stop : undefined }>
          { isLoading ? <SpinnerSvg isSpinning /> : 'Send' }
        </Button>
      </form>
    </>
  );
};

const KeyboardShortcutItem = (props: KeyboardShortcutItemProps) => {
  return (
    <>
      <span className = 'text-muted-foreground'>{ props.shortcut }</span>{ ' ' }
      <span>{ props.description }</span>
    </>
  );
};

interface KeyboardShortcutItemProps {
  description: string;
  shortcut:    string;
}

const keyboradChortcutList = [
  { description: 'Chat', shortcut: '⌘ + K' },
  { description: 'Send', shortcut: '⌘ + ↵' },
  { description: 'Select Friend', shortcut: '⌘ + ⇧ + K' },
  { description: 'Swtich Theme 🌙 | 🌞 | system', shortcut: '⌘ + P' },
  { description: 'Toggle Sidebar', shortcut: '⌘ + B' },
];

interface ChatProps {
  chatId:          string;
  friendId:        string;
  friendList:      Doc<'friend'>[];
  initialMessages: UIMessage[];
}
