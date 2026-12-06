'use client';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { surveysListQueryOptions } from '@/features/surveys/api/queries';
import type { SurveyListItem, SurveyStatus } from '@/features/surveys/api/types';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

const STATUS_CLASS: Record<SurveyStatus, string> = {
  published: 'border-foreground/20 bg-brand text-brand-foreground',
  draft: 'border-foreground/15 bg-muted text-muted-foreground',
  closed: 'border-foreground/15 bg-card text-foreground',
  archived: 'border-foreground/15 bg-card text-muted-foreground'
};

const STATUS_KEY = {
  published: 'statusPublished',
  draft: 'statusDraft',
  closed: 'statusClosed',
  archived: 'statusArchived'
} as const;

function relativeTime(
  dateStr: string,
  t: ReturnType<typeof useTranslations<'overview'>>,
  tCommon: ReturnType<typeof useTranslations<'common'>>
): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return tCommon('today');
  if (diffDays === 1) return tCommon('yesterday');
  if (diffDays < 7) return t('daysAgo', { count: diffDays });
  return date.toLocaleDateString();
}

function SurveyRow({ survey }: { survey: SurveyListItem }) {
  const t = useTranslations('overview');
  const tSurveys = useTranslations('surveys');
  const tCommon = useTranslations('common');
  const statusClass = STATUS_CLASS[survey.status];

  return (
    <Link
      href={`/dashboard/surveys/${survey.id}/review`}
      className='group flex items-start gap-2 rounded-lg border border-foreground/20 bg-card px-3 py-3 transition-colors hover:border-foreground/35 hover:bg-brand-wash/60'
    >
      <div className='min-w-0 flex-1'>
        <div className='flex items-start justify-between gap-2'>
          <p className='line-clamp-2 text-sm font-semibold leading-snug tracking-tight text-foreground'>
            {survey.title}
          </p>
          <Badge
            variant='secondary'
            className={cn(
              'shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide',
              statusClass
            )}
          >
            {survey.status === 'published' ? (
              <Icons.circleCheck className='mr-1 size-3' />
            ) : null}
            {tSurveys(STATUS_KEY[survey.status])}
          </Badge>
        </div>
        <div className='mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-muted-foreground uppercase tracking-wide'>
          <span>
            {t('responseCount', { count: survey.responsesCount })}
          </span>
          <span aria-hidden>·</span>
          <span>{relativeTime(survey.updatedAt, t, tCommon)}</span>
        </div>
      </div>
      <Icons.chevronRight className='mt-1 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100' />
    </Link>
  );
}

function SurveyRowSkeleton() {
  return (
    <div className='flex items-start gap-2 rounded-lg border border-foreground/20 px-3 py-3'>
      <div className='min-w-0 flex-1 space-y-2'>
        <Skeleton className='h-4 w-3/4' />
        <Skeleton className='h-3 w-1/3' />
      </div>
      <Skeleton className='h-5 w-16 shrink-0 rounded-lg' />
    </div>
  );
}

export function RecentSurveys() {
  const t = useTranslations('overview');
  const tSurveys = useTranslations('surveys');
  const { data, isLoading } = useQuery(
    surveysListQueryOptions({ page: 1, limit: 5, sort: 'updatedAt:desc' })
  );
  const recentSurveys = data?.surveys ?? [];

  const subtitle = isLoading
    ? t('loadingSurveys')
    : recentSurveys.length === 0
      ? t('noActivity')
      : t('updatedRecently', { count: recentSurveys.length });

  return (
    <SurvaiPanel className='flex h-full min-h-full flex-col'>
      <SurvaiPanelHeader
        title={t('recentSurveys')}
        subtitle={subtitle}
        badge={
          !isLoading && recentSurveys.length > 0 ? (
            <span className='rounded-lg border border-foreground/20 bg-brand px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-brand-foreground'>
              {recentSurveys.length}
            </span>
          ) : null
        }
        actions={
          <Link
            href='/dashboard/surveys'
            className='hidden font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:inline'
          >
            {t('viewAll')}
          </Link>
        }
      />
      <SurvaiPanelBody className='flex flex-1 flex-col gap-3 px-3 pt-3 pb-4 sm:px-4 sm:pb-5'>
        {isLoading ? (
          <div className='flex flex-1 flex-col gap-2'>
            {Array.from({ length: 4 }).map((_, i) => (
              <SurveyRowSkeleton key={i} />
            ))}
          </div>
        ) : recentSurveys.length === 0 ? (
          <div className='flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-foreground/25 bg-brand-soft/40 px-4 py-10 text-center'>
            <span className='mb-3 flex size-11 items-center justify-center rounded-lg border border-foreground/20 bg-foreground text-brand shadow-none'>
              <Icons.survey className='size-5' />
            </span>
            <p className='font-display text-sm font-bold uppercase tracking-tight text-foreground'>
              {tSurveys('empty')}
            </p>
            <p className='mt-1 max-w-[16rem] text-xs leading-relaxed text-muted-foreground'>
              {t('emptyRecentHint')}
            </p>
          </div>
        ) : (
          <>
            <div className='flex flex-1 flex-col gap-2'>
              {recentSurveys.map((survey) => (
                <SurveyRow key={survey.id} survey={survey} />
              ))}
            </div>
            <div className='mt-auto border-t border-foreground/15 pt-3'>
              <Link
                href='/dashboard/surveys'
                className='inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-foreground/25 bg-foreground px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-brand shadow-none transition-opacity hover:opacity-90'
              >
                {t('viewAllSurveys')}
                <Icons.arrowRight className='size-3 shrink-0' />
              </Link>
            </div>
          </>
        )}
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}
