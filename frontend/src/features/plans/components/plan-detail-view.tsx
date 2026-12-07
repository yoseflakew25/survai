'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSuspenseQuery } from '@tanstack/react-query';
import { planByIdOptions } from '../api/queries';
import { PlanEditor } from './plan-editor';
import { Skeleton } from '@/components/ui/skeleton';
import { AuthQueryBoundary } from '@/components/layout/auth-query-boundary';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';

interface PlanDetailViewProps {
  planId: string;
  /** When opened from a survey hub, regenerate that survey instead of creating another. */
  surveyId?: string;
}

export function PlanDetailView({ planId, surveyId }: PlanDetailViewProps) {
  return (
    <AuthQueryBoundary fallback={<PlanDetailSkeleton />}>
      <PlanDetailContent planId={planId} surveyId={surveyId} />
    </AuthQueryBoundary>
  );
}

function PlanDetailContent({ planId, surveyId }: { planId: string; surveyId?: string }) {
  const t = useTranslations('plan');
  const { data: plan, refetch } = useSuspenseQuery(planByIdOptions(planId));

  if (!plan) {
    const reviewHref = surveyId ? `/dashboard/surveys/${surveyId}/review` : '/dashboard/surveys';
    return (
      <div className='mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center'>
        <div className='flex size-12 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground'>
          <Icons.plan className='size-5 text-foreground' />
        </div>
        <div className='space-y-1.5'>
          <h2 className='font-display text-xl font-extrabold tracking-tight'>
            {t('planNotFound')}
          </h2>
          <p className='text-muted-foreground text-sm leading-relaxed'>{t('planNotFoundDesc')}</p>
        </div>
        <Button
          nativeButton={false}
          render={
            <Link
              href={reviewHref}
              aria-label={surveyId ? t('goToReviewAria') : t('backToSurveysAria')}
            />
          }
          className='h-10 rounded-lg border border-foreground/20 bg-brand px-4 font-semibold text-brand-foreground'
        >
          {surveyId ? t('goToReview') : t('backToSurveys')}
          <Icons.arrowRight className='ml-1.5 size-4' />
        </Button>
      </div>
    );
  }

  return (
    <PlanEditor
      plan={plan}
      surveyId={surveyId}
      onPlanUpdate={() => {
        refetch();
      }}
    />
  );
}

export function PlanDetailSkeleton() {
  return (
    <div className='grid gap-4 lg:grid-cols-12'>
      <div className='space-y-4 lg:col-span-6 xl:col-span-7'>
        <div className='overflow-hidden rounded-lg border border-foreground/20 bg-card'>
          <div className='border-b border-foreground/15 bg-brand-wash px-5 py-4'>
            <Skeleton className='h-5 w-40' />
            <Skeleton className='mt-2 h-3 w-56' />
          </div>
          <div className='space-y-3 p-5'>
            <Skeleton className='h-4 w-full' />
            <Skeleton className='h-4 w-[92%]' />
            <Skeleton className='h-4 w-[78%]' />
            <Skeleton className='mt-2 h-24 w-full rounded-lg' />
          </div>
        </div>
        <div className='overflow-hidden rounded-lg border border-foreground/20 bg-card'>
          <div className='border-b border-foreground/15 bg-brand-wash px-5 py-4'>
            <Skeleton className='h-5 w-36' />
          </div>
          <div className='space-y-3 p-5'>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className='flex items-start gap-3'>
                <Skeleton className='mt-0.5 size-6 shrink-0 rounded-lg' />
                <div className='min-w-0 flex-1 space-y-1.5'>
                  <Skeleton className='h-4 w-[80%]' />
                  <Skeleton className='h-3 w-[55%]' />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className='space-y-4 lg:col-span-6 xl:col-span-5'>
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className='overflow-hidden rounded-lg border border-foreground/20 bg-card'
          >
            <div className='border-b border-foreground/15 bg-brand-wash px-5 py-3.5'>
              <Skeleton className='h-4 w-32' />
            </div>
            <div className='space-y-2.5 p-4'>
              <Skeleton className='h-3.5 w-full' />
              <Skeleton className='h-3.5 w-[88%]' />
              <Skeleton className='h-3.5 w-[70%]' />
              {i === 1 ? <Skeleton className='mt-2 h-20 w-full rounded-lg' /> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
