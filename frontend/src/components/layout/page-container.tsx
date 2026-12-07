import React from 'react';
import { Heading } from '../ui/heading';
import type { InfobarContent } from '@/components/ui/infobar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  KpiCardSkeleton,
  PageHeaderSkeleton,
  PanelHeaderSkeleton
} from '@/components/ui/skeleton-patterns';

function PageSkeleton() {
  return (
    <div
      role='status'
      aria-label='Loading page'
      className='flex flex-1 flex-col gap-5'
    >
      <PageHeaderSkeleton />
      <div className='grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4'>
        {Array.from({ length: 4 }).map((_, i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
      <div className='grid grid-cols-1 gap-3 lg:grid-cols-7'>
        <div className='overflow-hidden rounded-lg border border-foreground/20 bg-card lg:col-span-4'>
          <PanelHeaderSkeleton titleWidth='w-40' subtitleWidth='w-48' />
          <div className='space-y-3 p-4'>
            <Skeleton className='h-48 w-full rounded-lg' />
            <div className='flex gap-2'>
              <Skeleton className='h-3 w-16' />
              <Skeleton className='h-3 w-20' />
              <Skeleton className='h-3 w-14' />
            </div>
          </div>
        </div>
        <div className='overflow-hidden rounded-lg border border-foreground/20 bg-card lg:col-span-3'>
          <PanelHeaderSkeleton titleWidth='w-32' subtitleWidth='w-40' withBadge />
          <div className='space-y-2 p-3'>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className='h-14 w-full rounded-lg' />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PageContainer({
  children,
  isLoading = false,
  access = true,
  accessFallback,
  pageTitle,
  pageDescription,
  infoContent,
  pageHeaderAction
}: {
  children: React.ReactNode;
  isLoading?: boolean;
  access?: boolean;
  accessFallback?: React.ReactNode;
  pageTitle?: string;
  pageDescription?: string;
  infoContent?: InfobarContent;
  pageHeaderAction?: React.ReactNode;
}) {
  if (!access) {
    return (
      <div role='status' className='flex flex-1 items-center justify-center p-4 md:px-6'>
        {accessFallback ?? (
          <div className='text-muted-foreground text-center text-lg'>
            You do not have access to this page.
          </div>
        )}
      </div>
    );
  }

  const content = isLoading ? <PageSkeleton /> : children;

  const hasHeader = pageTitle || pageHeaderAction;

  return (
    <div className='flex flex-1 flex-col px-4 pt-2 pb-4 md:px-6 md:pt-4'>
      {hasHeader && (
        <div className='mb-4 flex items-start justify-between gap-4'>
          <Heading
            title={pageTitle ?? ''}
            description={pageDescription ?? ''}
            infoContent={infoContent}
          />
          {pageHeaderAction && <div className='shrink-0'>{pageHeaderAction}</div>}
        </div>
      )}
      {content}
    </div>
  );
}
