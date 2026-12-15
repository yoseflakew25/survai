'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery
} from '@tanstack/react-query';
import {
  analyticsKeys,
  analyticsSummaryOptions,
  distributionsOptions,
  crossTabOptions,
  savedAnalysesOptions
} from '../api/queries';
import {
  createSavedAnalysis,
  deleteSavedAnalysis,
  exportAnalyticsCsv
} from '../api/service';
import type { Filter, SavedAnalysis } from '../api/types';
import { AnalyticsSummaryStats } from './analytics-summary-stats';
import { DistributionChart } from './distribution-chart';
import { CrossTabTable } from './cross-tab-table';
import { SavedAnalyses } from './saved-analyses';
import { SurveyComparePanel } from './survey-compare-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  SurvaiBrandCard,
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  onMintCtaClass
} from '@/components/survai-panel';
import { cn } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ChartAreaSkeleton,
  ChartBarsSkeleton,
  ChartDonutSkeleton
} from '@/components/ui/skeleton-patterns';
import { toast } from '@/lib/toast';
import Link from 'next/link';
import { canEditOrg, useAuth } from '@/lib/auth-context';
import { AuthQueryBoundary } from '@/components/layout/auth-query-boundary';
import { SurveyActivityFallback } from '@/features/surveys/components/survey-activity-fallback';
import { useTranslations } from 'next-intl';

const CROSSTAB_TYPES = new Set([
  'single_choice',
  'dropdown',
  'rating_scale'
]);

interface AnalyticsDashboardProps {
  surveyId: string;
}

export function AnalyticsDashboard({ surveyId }: AnalyticsDashboardProps) {
  return (
    <AuthQueryBoundary
      fallback={<SurveyActivityFallback activity='fetch-analytics' />}
    >
      <AnalyticsContent surveyId={surveyId} />
    </AuthQueryBoundary>
  );
}

/** Shared section chrome used across the page's main column. */
function AnalyticsSection({
  title,
  subtitle,
  badge,
  children,
  tone = 'soft'
}: {
  title: string;
  subtitle: string;
  badge?: ReactNode;
  children: ReactNode;
  tone?: 'brand' | 'primary' | 'soft';
}) {
  return (
    <SurvaiPanel>
      <SurvaiPanelHeader
        tone={tone}
        title={title}
        subtitle={subtitle}
        badge={badge}
      />
      <SurvaiPanelBody>{children}</SurvaiPanelBody>
    </SurvaiPanel>
  );
}

function AnalyticsContent({ surveyId }: { surveyId: string }) {
  const t = useTranslations('analytics');
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canEditOrg(user?.role);
  const [exporting, setExporting] = useState(false);
  const [savingView, setSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<Filter[]>([]);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);
  const [crosstabAId, setCrosstabAId] = useState<string | null>(null);
  const [crosstabBId, setCrosstabBId] = useState<string | null>(null);

  const { data: summary } = useSuspenseQuery(analyticsSummaryOptions(surveyId));
  const { data: distributions } = useSuspenseQuery(
    distributionsOptions(surveyId, activeFilters)
  );
  const { data: savedAnalyses = [] } = useQuery(savedAnalysesOptions(surveyId));

  const crosstabAxes = distributions.filter((d) =>
    CROSSTAB_TYPES.has(d.questionType)
  );
  const questionAId =
    (crosstabAId &&
    crosstabAxes.some((d) => d.questionId === crosstabAId)
      ? crosstabAId
      : crosstabAxes[0]?.questionId) ?? '';
  const questionBId =
    (crosstabBId &&
    crosstabAxes.some((d) => d.questionId === crosstabBId) &&
    crosstabBId !== questionAId
      ? crosstabBId
      : crosstabAxes.find((d) => d.questionId !== questionAId)?.questionId) ??
    '';
  const { data: crossTab, isLoading: crossTabLoading } = useQuery(
    crossTabOptions(surveyId, questionAId, questionBId, activeFilters)
  );

  function applyFilter(questionId: string, value: string, label?: string) {
    setActiveAnalysisId(null);
    setActiveFilters([{ questionId, op: 'eq', value }]);
    toast.success(t('filterApplied'), {
      description: t('filterAppliedDesc', { value: label ?? value })
    });
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      await exportAnalyticsCsv(surveyId);
      toast.success(t('csvDownloaded'));
    } catch (err) {
      toast.error(t('exportFailed'), {
        description: err instanceof Error ? err.message : t('exportCsvFailedDesc')
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveView(name: string) {
    setSavingView(true);
    try {
      const chartConfig =
        questionAId && questionBId
          ? {
              type: 'crosstab' as const,
              questionAId,
              questionBId
            }
          : null;
      const saved = await createSavedAnalysis(
        surveyId,
        name,
        activeFilters,
        chartConfig
      );
      await queryClient.invalidateQueries({
        queryKey: analyticsKeys.saved(surveyId)
      });
      setActiveAnalysisId(saved.id);
      toast.success(t('viewSaved'), {
        description: t('viewSavedDesc')
      });
    } catch (err) {
      toast.error(t('saveViewFailed'), {
        description: err instanceof Error ? err.message : t('tryAgainShort')
      });
    } finally {
      setSavingView(false);
    }
  }

  function handleApplySaved(analysis: SavedAnalysis) {
    setActiveFilters(analysis.filters);
    setActiveAnalysisId(analysis.id);
    const cfg = analysis.chartConfig;
    if (
      cfg &&
      typeof cfg === 'object' &&
      cfg.type === 'crosstab' &&
      typeof cfg.questionAId === 'string' &&
      typeof cfg.questionBId === 'string'
    ) {
      setCrosstabAId(cfg.questionAId);
      setCrosstabBId(cfg.questionBId);
    }
    toast.success(t('appliedView', { name: analysis.name }));
  }

  async function handleDeleteView(analysis: SavedAnalysis) {
    setDeletingViewId(analysis.id);
    try {
      await deleteSavedAnalysis(surveyId, analysis.id);
      await queryClient.invalidateQueries({
        queryKey: analyticsKeys.saved(surveyId)
      });
      if (activeAnalysisId === analysis.id) {
        setActiveAnalysisId(null);
      }
      toast.success(t('viewDeleted'), {
        description: t('viewDeletedDesc', { name: analysis.name })
      });
    } catch (err) {
      toast.error(t('deleteViewFailed'), {
        description: err instanceof Error ? err.message : t('tryAgainShort')
      });
    } finally {
      setDeletingViewId(null);
    }
  }

  const reportHref =
    activeAnalysisId != null
      ? `/dashboard/surveys/${surveyId}/reports?savedAnalysisId=${activeAnalysisId}`
      : `/dashboard/surveys/${surveyId}/reports`;

  return (
    <div className='space-y-4'>
      <div className='grid gap-6 lg:grid-cols-3'>
        {/* Main content */}
        <div className='space-y-6 lg:col-span-2'>
          {/* Summary Stats */}
          <AnalyticsSection
            tone='brand'
            title={t('responseSummary')}
            subtitle={t('responseSummarySubtitle')}
            badge={
              summary.surveyVersionId ? (
                <Badge className='rounded-lg border border-foreground/20 bg-brand font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'>
                  {t('versionChip', {
                    id: summary.surveyVersionId.slice(0, 8)
                  })}
                </Badge>
              ) : undefined
            }
          >
            <AnalyticsSummaryStats summary={summary} />
          </AnalyticsSection>

          {/* Distribution Charts */}
          <AnalyticsSection
            title={t('questionDistributions')}
            subtitle={
              activeFilters.length > 0
                ? t('filteredBreakdown')
                : t('perQuestionBreakdown')
            }
            badge={
              <Badge variant='secondary' className='text-xs'>
                {t('chartCount', { count: distributions.length })}
              </Badge>
            }
          >
            {distributions.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                {t('noCharts')}
              </p>
            ) : (
              <div className='grid gap-4 md:grid-cols-2'>
                {distributions.map((dist) => (
                  <DistributionChart
                    key={dist.questionId}
                    distribution={dist}
                    surveyId={surveyId}
                    onFilterBucket={(filterValue, label) =>
                      applyFilter(dist.questionId, filterValue, label)
                    }
                  />
                ))}
              </div>
            )}
          </AnalyticsSection>

          {/* Cross-Tab */}
          <AnalyticsSection
            title={t('crossTab')}
            subtitle={
              crossTab
                ? `${crossTab.questionAText} × ${crossTab.questionBText}`
                : t('compareTwo')
            }
            badge={
              <div className='flex flex-wrap items-center gap-1.5'>
                {crosstabAxes.length >= 2 ? (
                  <>
                    <select
                      className='border-input bg-background h-7 max-w-[9rem] rounded-md border px-1.5 text-xs'
                      value={questionAId}
                      onChange={(e) => {
                        setActiveAnalysisId(null);
                        setCrosstabAId(e.target.value);
                      }}
                      aria-label={t('crosstabRow')}
                    >
                      {crosstabAxes.map((d) => (
                        <option key={d.questionId} value={d.questionId}>
                          {d.questionText.slice(0, 40)}
                        </option>
                      ))}
                    </select>
                    <span className='text-muted-foreground text-xs'>×</span>
                    <select
                      className='border-input bg-background h-7 max-w-[9rem] rounded-md border px-1.5 text-xs'
                      value={questionBId}
                      onChange={(e) => {
                        setActiveAnalysisId(null);
                        setCrosstabBId(e.target.value);
                      }}
                      aria-label={t('crosstabColumn')}
                    >
                      {crosstabAxes
                        .filter((d) => d.questionId !== questionAId)
                        .map((d) => (
                          <option key={d.questionId} value={d.questionId}>
                            {d.questionText.slice(0, 40)}
                          </option>
                        ))}
                    </select>
                  </>
                ) : null}
                {crossTab ? (
                  <Badge variant='secondary' className='text-xs'>
                    {t('responseCount', { count: crossTab.totalResponses })}
                  </Badge>
                ) : null}
              </div>
            }
          >
            {!questionAId || !questionBId ? (
              <p className='text-sm text-muted-foreground'>
                {t('needTwoQuestions')}
              </p>
            ) : crossTabLoading ? (
              <div className='overflow-hidden rounded-lg border border-foreground/15'>
                <div className='grid grid-cols-4 gap-px bg-foreground/10'>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className='bg-brand-wash px-3 py-2'>
                      <Skeleton className='h-3 w-full' />
                    </div>
                  ))}
                </div>
                {Array.from({ length: 5 }).map((_, r) => (
                  <div
                    key={r}
                    className='grid grid-cols-4 gap-px border-t border-foreground/10 bg-foreground/5'
                  >
                    {Array.from({ length: 4 }).map((_, c) => (
                      <div key={c} className='bg-card px-3 py-2.5'>
                        <Skeleton className='h-3.5 w-[70%]' />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : crossTab ? (
              <CrossTabTable result={crossTab} />
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t('crosstabLoadFailed')}
              </p>
            )}
          </AnalyticsSection>
        </div>

        {/* Sidebar */}
        <div className='sticky top-[4.5rem] self-start space-y-6'>
          {canEdit ? (
            <SurvaiBrandCard
              title={t('generateReport')}
              description={
                activeAnalysisId ? t('reportUsesView') : t('reportAiHint')
              }
            >
              <Link href={reportHref} className='block w-full'>
                <Button
                  className={cn(onMintCtaClass, 'h-11 w-full')}
                  size='lg'
                >
                  {t('generateReportCta')}
                  <Icons.arrowRight className='ml-2 h-4 w-4' />
                </Button>
              </Link>
            </SurvaiBrandCard>
          ) : null}
          <SavedAnalyses
            analyses={savedAnalyses}
            activeFilters={activeFilters}
            activeAnalysisId={activeAnalysisId}
            canEdit={canEdit}
            saving={savingView}
            deletingId={deletingViewId}
            onApply={handleApplySaved}
            onClear={() => {
              setActiveFilters([]);
              setActiveAnalysisId(null);
            }}
            onSave={handleSaveView}
            onDelete={handleDeleteView}
          />
          <SurvaiPanel>
            <SurvaiPanelBody className='space-y-2'>
              <Button
                variant='outline'
                className='h-10 w-full rounded-lg'
                disabled={exporting}
                onClick={() => void handleExportCsv()}
              >
                {exporting ? (
                  <Icons.spinner className='mr-2 size-4 animate-spin' />
                ) : (
                  <Icons.fileTypeXls className='mr-2 size-4' />
                )}
                {t('exportCsv')}
              </Button>
            </SurvaiPanelBody>
          </SurvaiPanel>
          <SurveyComparePanel surveyId={surveyId} />
        </div>
      </div>
    </div>
  );
}

export function AnalyticsDashboardSkeleton() {
  return (
    <div className='space-y-4'>
      <div className='grid gap-6 lg:grid-cols-3'>
        <div className='space-y-6 lg:col-span-2'>
          <div className='overflow-hidden rounded-lg border border-foreground/20'>
            <div className='border-b border-border bg-brand-wash px-4 py-3'>
              <div className='space-y-1.5'>
                <Skeleton className='h-4 w-36 rounded' />
                <Skeleton className='h-3 w-52 rounded' />
              </div>
            </div>
            <div className='grid grid-cols-2 gap-3 p-4 xl:grid-cols-4'>
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className='rounded-lg border border-foreground/15 bg-card p-3.5'
                >
                  <Skeleton className='h-3 w-16' />
                  <Skeleton className='mt-3 h-8 w-14' />
                  <Skeleton className='mt-2 h-2.5 w-20' />
                </div>
              ))}
            </div>
          </div>

          <div className='overflow-hidden rounded-lg border border-foreground/20'>
            <div className='border-b border-border bg-brand-wash px-4 py-3'>
              <div className='space-y-1.5'>
                <Skeleton className='h-4 w-40 rounded' />
                <Skeleton className='h-3 w-48 rounded' />
              </div>
            </div>
            <div className='grid gap-4 p-4 md:grid-cols-2'>
              <div className='rounded-lg border border-foreground/10 p-3'>
                <ChartBarsSkeleton height={220} bars={8} />
              </div>
              <div className='flex items-center justify-center rounded-lg border border-foreground/10 p-3'>
                <ChartDonutSkeleton size={180} />
              </div>
            </div>
          </div>

          <div className='overflow-hidden rounded-lg border border-foreground/20'>
            <div className='border-b border-border bg-brand-wash px-4 py-3'>
              <div className='space-y-1.5'>
                <Skeleton className='h-4 w-40 rounded' />
                <Skeleton className='h-3 w-56 rounded' />
              </div>
            </div>
            <div className='space-y-3 p-4'>
              <div className='flex flex-wrap gap-2'>
                <Skeleton className='h-9 w-40 rounded-lg' />
                <Skeleton className='h-9 w-40 rounded-lg' />
                <Skeleton className='h-9 w-24 rounded-lg' />
              </div>
              <div className='overflow-hidden rounded-lg border border-foreground/15'>
                <div className='grid grid-cols-4 gap-px bg-foreground/10'>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className='bg-brand-wash px-3 py-2'>
                      <Skeleton className='h-3 w-full' />
                    </div>
                  ))}
                </div>
                {Array.from({ length: 5 }).map((_, r) => (
                  <div
                    key={r}
                    className='grid grid-cols-4 gap-px border-t border-foreground/10 bg-foreground/5'
                  >
                    {Array.from({ length: 4 }).map((_, c) => (
                      <div key={c} className='bg-card px-3 py-2.5'>
                        <Skeleton className='h-3.5 w-[70%]' />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className='space-y-6'>
          <div className='overflow-hidden rounded-lg border border-foreground/20'>
            <div className='border-b border-border bg-brand-wash px-4 py-3'>
              <Skeleton className='h-4 w-32' />
              <Skeleton className='mt-1.5 h-3 w-44' />
            </div>
            <div className='space-y-3 p-4'>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className='flex items-center gap-3'>
                  <Skeleton className='size-8 rounded-lg' />
                  <div className='min-w-0 flex-1 space-y-1.5'>
                    <Skeleton className='h-3.5 w-[80%]' />
                    <Skeleton className='h-2.5 w-[50%]' />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className='overflow-hidden rounded-lg border border-foreground/20'>
            <div className='border-b border-border bg-brand-wash px-4 py-3'>
              <Skeleton className='h-4 w-36' />
            </div>
            <div className='p-4'>
              <ChartAreaSkeleton height={220} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
