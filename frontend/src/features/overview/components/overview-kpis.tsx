'use client';

import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { overviewQueryOptions } from '@/features/overview/api/queries';
import type { OverviewKpi } from '@/features/overview/api/types';

function kpiLabel(
  label: string,
  t: ReturnType<typeof useTranslations<'overview'>>
) {
  if (label === 'Total Surveys') return t('kpiTotalSurveys');
  if (label === 'Total Responses') return t('kpiTotalResponses');
  if (label === 'Reports Generated') return t('kpiReportsGenerated');
  return label;
}

function kpiHint(
  hint: string,
  t: ReturnType<typeof useTranslations<'overview'>>
) {
  if (hint === 'In your workspace') return t('kpiInWorkspace');
  if (hint === 'Completed submissions') return t('kpiCompletedSubmissions');
  if (hint === 'AI reports saved') return t('kpiReportsSaved');
  return hint;
}

function TrendIcon({ trend }: { trend: OverviewKpi['trend'] }) {
  if (trend === 'down') return <Icons.trendingDown className='size-3' />;
  if (trend === 'flat') return <Icons.minus className='size-3' />;
  return <Icons.trendingUp className='size-3' />;
}

function WelcomeCard() {
  const t = useTranslations('overview');
  return (
    <article
      className={cn(
        'relative flex flex-col justify-center overflow-hidden rounded-lg border border-foreground/25 bg-brand-wash p-4'
      )}
    >
      <div
        className='pointer-events-none absolute inset-0 opacity-[0.14]'
        style={{
          backgroundImage:
            'linear-gradient(to right, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
        aria-hidden
      />
      <div className='relative z-10 space-y-2'>
        <h1 className='font-display text-2xl font-bold uppercase tracking-[-0.04em] text-foreground sm:text-[1.65rem]'>
          {t('welcome')}
        </h1>
        <p className='text-sm font-medium leading-relaxed text-muted-foreground'>
          {t('liveCounts')}
        </p>
      </div>
    </article>
  );
}

function KpiCard({ kpi }: { kpi: OverviewKpi }) {
  const t = useTranslations('overview');
  return (
    <article
      className={cn(
        'rounded-lg border border-foreground/20 bg-card p-4 transition-colors duration-200',
        'hover:border-foreground/35 hover:bg-brand-wash/50'
      )}
    >
      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0'>
          <p className='font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground'>
            {kpiLabel(kpi.label, t)}
          </p>
          <p className='mt-1 font-display text-3xl font-bold tracking-[-0.04em] tabular-nums text-foreground'>
            {kpi.value}
          </p>
          <p className='mt-1 font-mono text-[11px] tracking-wide text-muted-foreground uppercase'>
            {kpiHint(kpi.hint, t)}
          </p>
        </div>
        <Badge
          variant='secondary'
          className='shrink-0 rounded-lg border border-foreground/20 bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground'
        >
          <TrendIcon trend={kpi.trend} />
          {kpi.delta}
        </Badge>
      </div>
    </article>
  );
}

function KpiSkeleton() {
  return (
    <div className='rounded-lg border border-foreground/20 bg-card p-4'>
      <Skeleton className='h-3 w-24' />
      <Skeleton className='mt-3 h-8 w-20' />
      <Skeleton className='mt-2 h-3 w-28' />
    </div>
  );
}

export function OverviewKpis() {
  const t = useTranslations('overview');
  const { data, isLoading, isError } = useQuery(overviewQueryOptions());

  if (isLoading) {
    return (
      <div className='grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4'>
        {Array.from({ length: 4 }).map((_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className='rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive'>
        {t('statsLoadError')}
      </div>
    );
  }

  const kpis = data.kpis.filter((kpi) => kpi.label !== 'Completion Rate');

  return (
    <div className='grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4'>
      <WelcomeCard />
      {kpis.map((kpi) => (
        <KpiCard key={kpi.label} kpi={kpi} />
      ))}
    </div>
  );
}
