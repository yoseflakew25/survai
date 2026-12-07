import {
  SurvaiPanel,
  SurvaiPanelBody
} from '@/components/survai-panel';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ChartAreaSkeleton,
  PanelHeaderSkeleton
} from '@/components/ui/skeleton-patterns';

export function AreaGraphSkeleton() {
  return (
    <SurvaiPanel className='flex h-full flex-col'>
      <PanelHeaderSkeleton titleWidth='w-44' subtitleWidth='w-52' />
      <div className='flex flex-wrap gap-2 border-b border-foreground/10 bg-brand-wash/50 px-5 py-2.5'>
        <Skeleton className='h-6 w-24 rounded-lg' />
        <Skeleton className='h-6 w-20 rounded-lg' />
      </div>
      <SurvaiPanelBody className='flex flex-1 flex-col px-2 pt-4 pb-4 sm:px-4 sm:pb-5'>
        <ChartAreaSkeleton height={380} className='min-h-[380px] flex-1' />
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}
