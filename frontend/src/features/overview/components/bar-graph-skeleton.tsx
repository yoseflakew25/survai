import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartBarsSkeleton } from '@/components/ui/skeleton-patterns';

export function BarGraphSkeleton() {
  return (
    <Card>
      <CardHeader className='border-b border-border bg-brand-wash'>
        <div className='flex items-center gap-2'>
          <Skeleton className='h-5 w-[160px]' />
          <Skeleton className='h-5 w-[60px] rounded-full' />
        </div>
        <Skeleton className='mt-2 h-3.5 w-[180px]' />
      </CardHeader>
      <CardContent className='pt-4'>
        <ChartBarsSkeleton height={280} bars={12} />
      </CardContent>
    </Card>
  );
}
