'use client';

import type { ComponentProps } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SignInButton, useAuth, UserButton } from '@clerk/nextjs';
import { dark } from '@clerk/themes';
import { Button } from '@ui/kit/components/button';
import { cn } from '@ui/kit/lib/utils';
import { useAtomValue } from 'jotai';
import type { Route } from 'next';
import { useTheme } from 'next-themes';
import NextLink from 'next/link';

import { LogoSvg } from '@/components/svg/LogoSvg';

import { selectedChatIdAtom, selectedFriendIdAtom } from '@/lib/atoms';

import type { Doc } from '@/convex/_generated/dataModel';

// clerk's two packages disagree on this type once `undefined` is told apart from a missing field
const DARK = { theme: dark } as NonNullable<
  ComponentProps<typeof UserButton>[ 'appearance' ]
>;

// TODO make btns size-6 (24px)
// https://youtu.be/soFSSkf4oVY?si=sEMeAooIz414Us4e&t=62
export const Header = (props: HeaderProps) => {
  const selectedFriendId = useAtomValue(selectedFriendIdAtom);
  const selectedChatId = useAtomValue(selectedChatIdAtom);

  const { resolvedTheme } = useTheme();
  const { isLoaded, isSignedIn } = useAuth();

  const selectedFriend = props.friendList.find(
    (friend) => friend._id === selectedFriendId,
  ) ?? {
    name: '',
  };

  // no fallback to friendList[0]: before the atoms init it would flash the
  // default friend's name on another friend's chat page
  const finalFriendName =
    selectedFriend.name.charAt(0).toUpperCase() + selectedFriend.name.slice(1);

  const appearance = resolvedTheme === 'dark' ? DARK : {};

  return (
    <section className = { cn('flex gap-4', 'sticky top-2 z-1 pr-2 md:pr-4') }>
      { props.children }
      <header
        className = { cn(
          'flex h-[var(--header-height)] w-full items-center justify-between px-2 sm:px-4',
          'rounded-md',
          'bg-sidebar',
          'brand:bg-gradient-to-bl brand:from-gradient-layout-secondary-1 brand:to-gradient-layout-secondary-2',
          'shadow-lg',
        ) }>
        <NextLink
          className = 'text-centertext-lg text-red-550 font-semibold text-shadow-2xs'
          href = '/'>
          <LogoSvg className = { cn('h-8 w-8 cursor-pointer') } />
        </NextLink>

        <div className = 'mx-auto hidden sm:block'>
          <NextLink
            className = 'text-center text-sm font-semibold text-shadow-2xs sm:text-lg'
            href = {
              (selectedChatId && selectedFriendId
                ? `/chat/${ selectedChatId }/${ selectedFriendId }`
                : '/chat') as Route
            }>
            💬 Chat { finalFriendName ? `with ${ finalFriendName }` : '' }
          </NextLink>
        </div>

        <div className = 'flex items-center justify-between gap-2 text-xs'>
          <section className = 'min-w-9'>
            <AnimatePresence mode = 'wait'>
              { isLoaded && !isSignedIn && (
                <motion.div key = 'sign-in' { ...fadeAnimation } className = ''>
                  <SignInButton
                    appearance = { appearance }
                    mode = 'modal'
                    oauthFlow = 'popup'>
                    <Button
                      className = 'gradient-outline-container'
                      size = 'icon'
                      variant = 'ghost'>
                      <span className = 'gradient-outline-content grid place-items-center rounded-md'>
                        🔑
                      </span>
                    </Button>
                  </SignInButton>
                </motion.div>
              ) }
            </AnimatePresence>

            { isLoaded && isSignedIn && (
              <AnimatePresence mode = 'wait'>
                <motion.div key = 'user-button' { ...fadeAnimation }>
                  <Button size = 'icon' variant = 'ghost'>
                    <UserButton
                      appearance = { appearance }
                      userProfileProps = {{ appearance }}
                    />
                  </Button>
                </motion.div>
              </AnimatePresence>
            ) }
          </section>
        </div>
      </header>
    </section>
  );
};

const fadeAnimation = {
  animate:    { opacity: 1 },
  exit:       { opacity: 0 },
  initial:    { opacity: 0 },
  transition: { duration: 0.05 },
} as const;

interface HeaderProps extends React.PropsWithChildren {
  friendList: Doc<'friend'>[];
}
