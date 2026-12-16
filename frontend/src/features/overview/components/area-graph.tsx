'use client';

import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts';
import { useQuery } from '@tanstack/react-query';

import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart';
import { useTranslations } from 'next-intl';
import { overviewQueryOptions } from '@/features/overview/api/queries';
import { authTenantScope, useAuth } from '@/lib/auth-context';
import { AreaGraphSkeleton } from './area-graph-skeleton';

const chartColors = {
  completed: 'var(--chart-1)',
  started: 'var(--chart-2)'
} as const;

export function AreaGraph() {
  const t = useTranslations('overview');
  const chartConfig = {
    completed: {
      label: t('completed'),
      color: chartColors.completed
    },
    started: {
      label: t('started'),
      color: chartColors.started
    }
  } satisfies ChartConfig;
  const { user } = useAuth();
  const { data, isLoading, isError } = useQuery(
    overviewQueryOptions(authTenantScope(user))
  );

  if (isLoading) return <AreaGraphSkeleton />;

  if (isError || !data) {
    return (
      <SurvaiPanel className='flex h-full flex-col'>
        <SurvaiPanelHeader
          title={t('responseActivity')}
          subtitle={t('activityLoadError')}
        />
      </SurvaiPanel>
    );
  }

  const chartData = data.activity.map((p) => ({
    month: p.label,
    completed: p.completed,
    started: p.started
  }));
  const hasAny = chartData.some((p) => p.started > 0 || p.completed > 0);

  return (
    <SurvaiPanel className='flex h-full flex-col'>
      <SurvaiPanelHeader
        title={t('responseActivity')}
        subtitle={t('activitySubtitle')}
        badge={
          <div className='flex flex-wrap gap-2'>
            <span className='inline-flex items-center gap-1.5 rounded-lg border border-foreground/20 bg-card px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-foreground'>
              <span
                className='size-2 rounded-full bg-[var(--chart-1)]'
                aria-hidden='true'
              />
              {t('completed')}
            </span>
            <span className='inline-flex items-center gap-1.5 rounded-lg border border-foreground/20 bg-card px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-foreground'>
              <span
                className='size-2 rounded-full bg-[var(--chart-2)]'
                aria-hidden='true'
              />
              {t('started')}
            </span>
          </div>
        }
      />
      <SurvaiPanelBody className='flex flex-1 flex-col px-2 pt-4 pb-4 sm:px-4 sm:pb-5'>
        {!hasAny ? (
          <div className='flex flex-1 items-center justify-center rounded-lg border border-dashed border-foreground/25 bg-brand-soft/30 px-4 py-16 text-center'>
            <div>
              <p className='font-display text-sm font-bold uppercase tracking-tight text-foreground'>
                {t('noResponses')}
              </p>
              <p className='text-muted-foreground mt-1 max-w-sm text-xs leading-relaxed'>
                {t('noResponsesHint')}
              </p>
            </div>
          </div>
        ) : (
          <ChartContainer
            config={chartConfig}
            className='aspect-auto h-[380px] w-full min-h-[380px] flex-1'
          >
            <AreaChart
              accessibilityLayer
              data={chartData}
              margin={{ left: 8, right: 8, top: 8 }}
            >
              <CartesianGrid vertical={false} strokeDasharray='3 3' />
              <XAxis
                dataKey='month'
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <defs>
                <DottedBackgroundPattern config={chartConfig} />
              </defs>
              <Area
                dataKey='started'
                type='natural'
                fill='url(#dotted-background-pattern-started)'
                fillOpacity={0.45}
                stroke='var(--color-started)'
                stackId='a'
                strokeWidth={1.6}
              />
              <Area
                dataKey='completed'
                type='natural'
                fill='url(#dotted-background-pattern-completed)'
                fillOpacity={0.35}
                stroke='var(--color-completed)'
                stackId='a'
                strokeWidth={1.6}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}

const DottedBackgroundPattern = ({ config }: { config: ChartConfig }) => {
  const items = Object.fromEntries(
    Object.entries(config).map(([key, value]) => [key, value.color])
  );
  return (
    <>
      {Object.entries(items).map(([key, value]) => (
        <pattern
          key={key}
          id={`dotted-background-pattern-${key}`}
          x='0'
          y='0'
          width='7'
          height='7'
          patternUnits='userSpaceOnUse'
        >
          <circle cx='5' cy='5' r='1.5' fill={value} opacity={0.5}></circle>
        </pattern>
      ))}
    </>
  );
};
