import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelFooter,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import { Skeleton } from '@/components/ui/skeleton';

export function PokemonSkeleton() {
  return (
    <div className='space-y-3'>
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
            <div className='relative'>
              <Skeleton className='size-40 rounded-lg' />
              <Skeleton className='absolute -top-2 -right-2 h-6 w-14 rounded-full' />
            </div>
            <div className='w-full flex-1 space-y-3'>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className='space-y-1.5'>
                  <div className='flex justify-between gap-3'>
                    <Skeleton className='h-3.5 w-24' />
                    <Skeleton className='h-3.5 w-8' />
                  </div>
                  <Skeleton
                    className='h-2 rounded-lg'
                    style={{ width: `${55 + ((i * 17) % 40)}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
        </SurvaiPanelBody>
        <SurvaiPanelFooter>
          <Skeleton className='h-3 w-64 max-w-full' />
        </SurvaiPanelFooter>
      </SurvaiPanel>
    </div>
  );
}
