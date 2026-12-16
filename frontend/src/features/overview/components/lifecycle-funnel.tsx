'use client';

import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import { LifecycleRowSkeleton } from '@/components/ui/skeleton-patterns';
import { overviewQueryOptions } from '@/features/overview/api/queries';
import { authTenantScope, useAuth } from '@/lib/auth-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

function stageLabel(
  key: string,
  fallback: string,
  tSurveys: ReturnType<typeof useTranslations<'surveys'>>
) {
  if (key === 'plan') return tSurveys('tabPlan');
  if (key === 'review') return tSurveys('tabReview');
  if (key === 'collect') return tSurveys('tabCollect');
  if (key === 'analytics') return tSurveys('tabAnalytics');
  if (key === 'report') return tSurveys('tabReport');
  return fallback;
}

const STAGE_HREF: Record<string, string> = {
  plan: '/dashboard/plans',
  review: '/dashboard/surveys',
  collect: '/dashboard/surveys',
  analytics: '/dashboard/surveys',
  report: '/dashboard/surveys'
};

export function LifecycleFunnel() {
  const t = useTranslations('overview');
  const tSurveys = useTranslations('surveys');
  const { user } = useAuth();
  const { data, isLoading, isError } = useQuery(
    overviewQueryOptions(authTenantScope(user))
  );

  if (isLoading) {
    return (
      <SurvaiPanel className='flex h-full flex-col'>
        <SurvaiPanelHeader title={t('lifecycle')} subtitle={t('loadingPipeline')} />
        <SurvaiPanelBody className='flex flex-1 flex-col gap-2'>
          {Array.from({ length: 5 }).map((_, i) => (
            <LifecycleRowSkeleton key={i} />
          ))}
        </SurvaiPanelBody>
      </SurvaiPanel>
    );
  }

  if (isError || !data) {
    return (
      <SurvaiPanel className='flex h-full flex-col'>
        <SurvaiPanelHeader title={t('lifecycle')} subtitle={t('pipelineLoadError')} />
        <SurvaiPanelBody>
          <p className='text-sm text-destructive'>{t('refreshRetry')}</p>
        </SurvaiPanelBody>
      </SurvaiPanel>
    );
  }

  const stages = data.lifecycle;
  const maxCount = Math.max(1, ...stages.map((s) => s.count));
  const total = stages.reduce((sum, s) => sum + s.count, 0);

  return (
    <SurvaiPanel className='flex h-full flex-col'>
      <SurvaiPanelHeader
        title={t('lifecycle')}
        subtitle={total === 0 ? t('noWorkspaceActivity') : t('lifecycleGlance')}
      />
      <SurvaiPanelBody className='flex flex-1 flex-col gap-2'>
        {stages.map((stage, index) => {
          const fill = Math.round((stage.count / maxCount) * 100);
          const href = STAGE_HREF[stage.key] ?? '/dashboard/surveys';
          return (
            <Link
              key={stage.key}
              href={href}
              className='group relative flex items-center gap-3 overflow-hidden rounded-lg border border-foreground/20 bg-card px-3 py-2.5 transition-colors hover:border-foreground/35 hover:bg-brand-wash/60'
            >
              <div
                className='pointer-events-none absolute inset-y-0 left-0 bg-brand/25 transition-all'
                style={{ width: `${fill}%` }}
                aria-hidden
              />
              <div className='relative min-w-0 flex-1'>
                <p className='text-sm font-semibold tracking-tight text-foreground'>
                  {stageLabel(stage.key, stage.label, tSurveys)}
                </p>
                <p className='font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground'>
                  {t('stageOf', { current: index + 1, total: stages.length })}
                </p>
              </div>
              <p className='relative font-display text-xl font-bold tabular-nums tracking-tight text-foreground'>
                {stage.count.toLocaleString()}
              </p>
              {index < stages.length - 1 ? (
                <Icons.chevronRight className='text-muted-foreground relative size-4 shrink-0 opacity-50' />
              ) : (
                <span className='relative size-4 shrink-0' aria-hidden />
              )}
            </Link>
          );
        })}
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}
