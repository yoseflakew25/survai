import { Suspense } from 'react';
import { SurveyTable } from '@/features/surveys/components/survey-tables';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeaderSkeleton } from '@/components/ui/skeleton-patterns';
import { DataTableSkeleton } from '@/components/ui/table/data-table-skeleton';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Surveys',
  description: 'Build, publish, and collect responses for your surveys'
};

/**
 * Auth-gated list: do not SSR-prefetch. Server fetch has no browser cookies,
 * so a pending dehydrate rejects with "Could not validate credentials".
 * SurveyTable loads via useSuspenseQuery after RequireAuth.
 */
export default function SurveysPage() {
  return (
    <div className='flex flex-1 flex-col px-4 pt-2 pb-4 md:px-6 md:pt-4'>
      <Suspense fallback={<SurveysPageSkeleton />}>
        <SurveyTable />
      </Suspense>
    </div>
  );
}

function SurveysPageSkeleton() {
  return (
    <div className='flex flex-1 flex-col space-y-5'>
      <PageHeaderSkeleton />
      <div className='flex flex-wrap items-center gap-2'>
        <Skeleton className='h-9 w-56 rounded-lg' />
        <Skeleton className='h-9 w-28 rounded-lg' />
      </div>
      <DataTableSkeleton
        columnCount={5}
        rowCount={8}
        filterCount={0}
        withViewOptions={false}
        cellWidths={['40%', '15%', '15%', '18%', '12%']}
      />
    </div>
  );
}
