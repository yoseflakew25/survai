import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartDonutSkeleton } from '@/components/ui/skeleton-patterns';

export function PieGraphSkeleton() {
  return (
    <Card className='flex h-full flex-col'>
      <CardHeader className='items-center border-b border-border bg-brand-wash pb-4'>
        <div className='flex items-center gap-2'>
          <Skeleton className='h-5 w-[100px]' />
          <Skeleton className='h-5 w-[60px] rounded-full' />
        </div>
        <Skeleton className='mt-2 h-3.5 w-[150px]' />
      </CardHeader>
      <CardContent className='flex flex-1 items-center justify-center pt-6 pb-4'>
        <ChartDonutSkeleton size={220} />
      </CardContent>
    </Card>
  );
}