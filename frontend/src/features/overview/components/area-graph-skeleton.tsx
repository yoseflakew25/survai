import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import { Skeleton } from '@/components/ui/skeleton';

export function AreaGraphSkeleton() {
  return (
    <SurvaiPanel className='flex h-full flex-col'>
      <SurvaiPanelHeader
        title={<Skeleton className='h-5 w-[160px]' />}
        subtitle={undefined}
        badge={<Skeleton className='h-5 w-16 rounded-lg' />}
      />
      <SurvaiPanelBody className='px-4 pt-4 pb-5'>
        <div className='relative aspect-auto h-[380px] w-full'>
          <div className='absolute inset-0 rounded-lg bg-muted/30' />
          <Skeleton className='absolute right-0 bottom-0 left-0 h-px' />
          <Skeleton className='absolute top-0 bottom-0 left-0 w-px' />
        </div>
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}
