import React from 'react';
import { SidebarTrigger } from '../ui/sidebar';
import { Separator } from '../ui/separator';
import { Breadcrumbs } from '../breadcrumbs';
import SearchInput from '../search-input';
import { ThemeModeToggle } from '../themes/theme-mode-toggle';
import { LanguageSwitcher } from '@/components/language-switcher';
import { NotificationCenter } from '@/features/notifications/components/notification-center';

export default function Header() {
  return (
    <header className='app-top-header sticky top-0 z-20 flex h-[var(--header-height)] shrink-0 items-center justify-between gap-2'>
      <div className='flex items-center gap-2 px-4'>
        <SidebarTrigger className='-ml-1 rounded-lg' />
        <Separator
          orientation='vertical'
          className='mr-2 h-4 bg-foreground/25 data-vertical:self-center'
        />
        <Breadcrumbs />
      </div>

      <div className='flex items-center gap-2 px-4'>
        <div className='hidden md:flex'>
          <SearchInput />
        </div>
        <LanguageSwitcher />
        <ThemeModeToggle />
        <NotificationCenter />
      </div>
    </header>
  );
}
