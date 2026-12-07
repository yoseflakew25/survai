import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface DataTableSkeletonProps extends React.ComponentProps<'div'> {
  columnCount: number;
  rowCount?: number;
  filterCount?: number;
  cellWidths?: string[];
  withViewOptions?: boolean;
  withPagination?: boolean;
  shrinkZero?: boolean;
}

export function DataTableSkeleton({
  columnCount,
  rowCount = 10,
  filterCount = 0,
  cellWidths = ['auto'],
  withViewOptions = true,
  withPagination = true,
  shrinkZero = false,
  className,
  ...props
}: DataTableSkeletonProps) {
  const cozyCellWidths = Array.from(
    { length: columnCount },
    (_, index) => cellWidths[index % cellWidths.length] ?? 'auto'
  );

  return (
    <div className={cn('flex flex-1 flex-col space-y-4', className)} {...props}>
      <div className='flex w-full items-center justify-between gap-2 overflow-auto p-1'>
        <div className='flex flex-1 flex-wrap items-center gap-2'>
          {filterCount > 0
            ? Array.from({ length: filterCount }).map((_, i) => (
                <div key={i} className='relative'>
                  <Skeleton className='h-9 w-40 rounded-lg' />
                  {i === 0 ? (
                    <Skeleton className='absolute top-1/2 left-3 size-3.5 -translate-y-1/2 rounded-sm opacity-40' />
                  ) : null}
                </div>
              ))
            : null}
        </div>
        {withViewOptions ? (
          <div className='ml-auto hidden items-center gap-2 lg:flex'>
            <Skeleton className='h-9 w-24 rounded-lg' />
            <Skeleton className='h-9 w-[4.5rem] rounded-lg' />
          </div>
        ) : null}
      </div>

      <div className='overflow-hidden rounded-lg border border-foreground/15 bg-card shadow-none'>
        <Table>
          <TableHeader className='border-b border-foreground/20 bg-brand-wash'>
            <TableRow className='hover:bg-transparent'>
              {Array.from({ length: columnCount }).map((_, j) => (
                <TableHead
                  key={j}
                  className='first:pl-4 last:pr-4'
                  style={{
                    width: cozyCellWidths[j],
                    minWidth: shrinkZero ? cozyCellWidths[j] : 'auto'
                  }}
                >
                  <div className='flex items-center gap-2'>
                    <Skeleton className='h-3.5 w-[70%]' />
                    {j < 2 ? <Skeleton className='size-3 shrink-0 rounded-sm' /> : null}
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rowCount }).map((_, i) => (
              <TableRow key={i} className='hover:bg-transparent'>
                {Array.from({ length: columnCount }).map((_, j) => (
                  <TableCell
                    key={j}
                    className='first:pl-4 last:pr-4'
                    style={{
                      width: cozyCellWidths[j],
                      minWidth: shrinkZero ? cozyCellWidths[j] : 'auto'
                    }}
                  >
                    {j === 0 ? (
                      <div className='space-y-1.5 py-0.5'>
                        <Skeleton className='h-4 w-[85%]' />
                        <Skeleton className='h-3 w-[45%]' />
                      </div>
                    ) : j === columnCount - 1 ? (
                      <Skeleton className='ml-auto h-7 w-7 rounded-lg' />
                    ) : j === 1 || j === 2 ? (
                      <Skeleton className='h-5 w-16 rounded-lg' />
                    ) : (
                      <Skeleton className='h-4 w-[60%]' />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {withPagination ? (
          <div className='flex w-full items-center justify-between gap-3 border-t border-border px-3 py-2.5'>
            <Skeleton className='h-4 w-28 rounded' />
            <div className='flex items-center gap-2'>
              <Skeleton className='hidden h-8 w-16 rounded-lg sm:block' />
              <Skeleton className='h-4 w-20 rounded-lg' />
              <Skeleton className='size-8 rounded-lg' />
              <Skeleton className='size-8 rounded-lg' />
              <Skeleton className='hidden size-8 rounded-lg lg:block' />
              <Skeleton className='hidden size-8 rounded-lg lg:block' />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
