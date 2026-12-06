import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelFooter,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import { Skeleton } from '@/components/ui/skeleton';

export function PokemonSkeleton() {
  return (
    <div className='animate-pulse space-y-3'>
      <SurvaiPanel>
        <SurvaiPanelHeader
          title={<Skeleton className='h-5 w-40' />}
          subtitle={undefined}
        />
        <SurvaiPanelBody>
          <div className='flex flex-wrap gap-2'>
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className='h-9 w-14 rounded-lg' />
            ))}
          </div>
        </SurvaiPanelBody>
      </SurvaiPanel>

      <SurvaiPanel>
        <SurvaiPanelHeader
          title={<Skeleton className='h-5 w-32' />}
          badge={<Skeleton className='h-5 w-16 rounded-lg' />}
        />
        <SurvaiPanelBody>
          <div className='flex flex-col items-center gap-6 sm:flex-row'>
            <Skeleton className='size-40 rounded-lg' />
            <div className='w-full flex-1 space-y-3'>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className='space-y-1'>
                  <div className='flex justify-between'>
                    <Skeleton className='h-4 w-24' />
                    <Skeleton className='h-4 w-8' />
                  </div>
                  <Skeleton className='h-2 w-full rounded-lg' />
                </div>
              ))}
            </div>
          </div>
        </SurvaiPanelBody>
        <SurvaiPanelFooter>
          <Skeleton className='h-3 w-64' />
        </SurvaiPanelFooter>
      </SurvaiPanel>
    </div>
  );
}
