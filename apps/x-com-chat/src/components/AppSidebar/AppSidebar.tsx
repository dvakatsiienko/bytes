import type { Route } from 'next';
import Link from 'next/link';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
} from '@/components/ui/sidebar';

import { ThemeSettings } from './ThemeSettings';

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className = 'pt-6'>
        <header className = 'flex items-center justify-center'>
          <Link className = 'text-lg font-bold' href = '/'>
            X-COM Chat
          </Link>
        </header>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className = 'h-full gap-2 pl-4 font-semibold'>
          { linkList.map((link) => (
            <Link key = { link.href } href = { link.href }>
              { link.label }
            </Link>
          )) }
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className = 'pb-(--layout-offset)'>
        <ThemeSettings />
      </SidebarFooter>
    </Sidebar>
  );
}

const linkList = [
  {
    // next's typed routes miss the bare address of an optional catch-all
    href:  '/chat' as Route,
    label: '💬 Chat',
  },
  {
    href:  '/settings',
    label: '⚙️ Settings',
  },
] satisfies { href: Route; label: string }[];
