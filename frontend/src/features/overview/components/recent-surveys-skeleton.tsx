import {
  SurvaiPanel,
  SurvaiPanelBody
} from '@/components/survai-panel';
import {
  PanelHeaderSkeleton,
  SurveyRowSkeleton
} from '@/components/ui/skeleton-patterns';

export function RecentSurveysSkeleton() {
  return (
    <SurvaiPanel className='flex h-full min-h-full flex-col'>
      <PanelHeaderSkeleton
        titleWidth='w-36'
        subtitleWidth='w-44'
        withBadge
      />
      <SurvaiPanelBody className='flex flex-1 flex-col gap-2'>
        {Array.from({ length: 5 }).map((_, i) => (
          <SurveyRowSkeleton key={i} />
        ))}
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}
