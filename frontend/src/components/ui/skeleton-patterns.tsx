import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Page title + subtitle + optional action slot. */
export function PageHeaderSkeleton({
  className,
  withAction = true
}: {
  className?: string;
  withAction?: boolean;
}) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className='min-w-0 space-y-2'>
        <Skeleton className='h-8 w-44 max-w-[70vw]' />
        <Skeleton className='h-4 w-72 max-w-[85vw]' />
      </div>
      {withAction ? <Skeleton className='h-9 w-36 rounded-lg' /> : null}
    </div>
  );
}

/** Mint wash panel header matching SurvaiPanelHeader. */
export function PanelHeaderSkeleton({
  className,
  withBadge = false,
  titleWidth = 'w-40',
  subtitleWidth = 'w-56'
}: {
  className?: string;
  withBadge?: boolean;
  titleWidth?: string;
  subtitleWidth?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-b border-foreground/25 bg-brand-wash px-5 py-3.5',
        className
      )}
    >
      <div className='min-w-0 flex-1 space-y-2'>
        <Skeleton className={cn('h-5', titleWidth)} />
        <Skeleton className={cn('h-3', subtitleWidth)} />
      </div>
      {withBadge ? <Skeleton className='h-6 w-14 rounded-lg' /> : null}
    </div>
  );
}

/** Overview welcome card (grid-pattern mint wash). */
export function WelcomeCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative flex flex-col justify-center overflow-hidden rounded-lg border border-foreground/25 bg-brand-wash p-4',
        className
      )}
    >
      <div
        className='pointer-events-none absolute inset-0 opacity-[0.1]'
        style={{
          backgroundImage:
            'linear-gradient(to right, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
        aria-hidden
      />
      <div className='relative z-10 space-y-3'>
        <Skeleton className='h-7 w-48 bg-foreground/10' />
        <Skeleton className='h-4 w-64 max-w-full bg-foreground/10' />
        <Skeleton className='h-4 w-40 bg-foreground/10' />
      </div>
    </div>
  );
}

/** KPI tile: label, big number, hint, trend badge. */
export function KpiCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-foreground/20 bg-card p-4',
        className
      )}
    >
      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0 flex-1 space-y-2.5'>
          <Skeleton className='h-3 w-24' />
          <Skeleton className='h-9 w-20' />
          <Skeleton className='h-3 w-28' />
        </div>
        <Skeleton className='h-6 w-14 shrink-0 rounded-lg' />
      </div>
    </div>
  );
}

/** Attention / survey list row with icon, copy, and badge. */
export function AttentionRowSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border border-foreground/20 bg-card px-3 py-3',
        className
      )}
    >
      <Skeleton className='size-8 shrink-0 rounded-lg' />
      <div className='min-w-0 flex-1 space-y-2'>
        <div className='flex items-start justify-between gap-2'>
          <Skeleton className='h-4 w-[70%]' />
          <Skeleton className='h-5 w-16 shrink-0 rounded-lg' />
        </div>
        <Skeleton className='h-3 w-[55%]' />
      </div>
    </div>
  );
}

/** Lifecycle funnel stage row. */
export function LifecycleRowSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative flex items-center gap-3 overflow-hidden rounded-lg border border-foreground/20 bg-card px-3 py-2.5',
        className
      )}
    >
      <div className='min-w-0 flex-1 space-y-1.5'>
        <Skeleton className='h-4 w-24' />
        <Skeleton className='h-2.5 w-16' />
      </div>
      <Skeleton className='h-7 w-8' />
      <Skeleton className='size-4 shrink-0 rounded' />
    </div>
  );
}

/** Recent survey row. */
export function SurveyRowSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-lg border border-foreground/20 bg-card px-3 py-3',
        className
      )}
    >
      <div className='min-w-0 flex-1 space-y-2'>
        <div className='flex items-start justify-between gap-2'>
          <Skeleton className='h-4 w-[72%]' />
          <Skeleton className='h-5 w-16 shrink-0 rounded-lg' />
        </div>
        <div className='flex items-center gap-2'>
          <Skeleton className='h-3 w-20' />
          <Skeleton className='h-3 w-3 rounded-full' />
          <Skeleton className='h-3 w-16' />
        </div>
      </div>
      <Skeleton className='mt-1 size-4 shrink-0' />
    </div>
  );
}

/** Area/line chart placeholder with grid + wave path. */
export function ChartAreaSkeleton({
  className,
  height = 380
}: {
  className?: string;
  height?: number;
}) {
  return (
    <div
      className={cn('relative w-full overflow-hidden', className)}
      style={{ height }}
      aria-hidden
    >
      {/* Horizontal grid lines */}
      <div className='absolute inset-x-0 top-4 bottom-8 flex flex-col justify-between px-2'>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className='h-px w-full bg-foreground/[0.06]' />
        ))}
      </div>

      {/* Y-axis ticks */}
      <div className='absolute top-4 bottom-8 left-0 flex w-8 flex-col justify-between'>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className='h-2 w-5' />
        ))}
      </div>

      {/* Soft area fill + stroke */}
      <svg
        className='absolute inset-x-8 top-6 bottom-10 h-[calc(100%-4rem)] w-[calc(100%-4rem)] text-muted-foreground/40'
        viewBox='0 0 400 200'
        preserveAspectRatio='none'
      >
        <defs>
          <linearGradient id='skel-area-fill' x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor='currentColor' stopOpacity='0.22' />
            <stop offset='100%' stopColor='currentColor' stopOpacity='0.02' />
          </linearGradient>
        </defs>
        <path
          d='M0 150 C40 140, 70 90, 110 100 S180 160, 220 120 S300 40, 340 70 S380 130, 400 110 L400 200 L0 200 Z'
          fill='url(#skel-area-fill)'
        />
        <path
          d='M0 150 C40 140, 70 90, 110 100 S180 160, 220 120 S300 40, 340 70 S380 130, 400 110'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeOpacity='0.35'
          vectorEffect='non-scaling-stroke'
        />
        <path
          d='M0 170 C50 165, 80 130, 120 140 S200 180, 240 150 S310 80, 350 100 S385 150, 400 145'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.5'
          strokeOpacity='0.2'
          strokeDasharray='4 4'
          vectorEffect='non-scaling-stroke'
        />
      </svg>

      {/* X-axis labels */}
      <div className='absolute right-2 bottom-1 left-8 flex justify-between'>
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className='h-2.5 w-8' />
        ))}
      </div>
    </div>
  );
}

/** Vertical bar chart placeholder. */
export function ChartBarsSkeleton({
  className,
  height = 280,
  bars = 12
}: {
  className?: string;
  height?: number;
  bars?: number;
}) {
  const heights = [42, 68, 55, 88, 35, 72, 48, 91, 58, 77, 44, 63];
  return (
    <div
      className={cn('relative flex w-full items-end gap-2 pt-6', className)}
      style={{ height }}
      aria-hidden
    >
      <div className='absolute inset-x-0 top-4 bottom-6 flex flex-col justify-between'>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className='h-px w-full bg-foreground/[0.06]' />
        ))}
      </div>
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} className='relative z-[1] flex flex-1 flex-col items-center gap-2'>
          <Skeleton
            className='w-full rounded-t-sm rounded-b-none'
            style={{ height: `${heights[i % heights.length]}%` }}
          />
          <Skeleton className='h-2 w-6' />
        </div>
      ))}
    </div>
  );
}

/** Donut chart + legend. */
export function ChartDonutSkeleton({
  className,
  size = 220
}: {
  className?: string;
  size?: number;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-5 pb-2', className)} aria-hidden>
      <div className='relative' style={{ width: size, height: size }}>
        <Skeleton className='size-full rounded-full' />
        <div className='absolute inset-[22%] rounded-full bg-card' />
        <div className='absolute inset-0 flex flex-col items-center justify-center gap-2'>
          <Skeleton className='h-7 w-14' />
          <Skeleton className='h-3 w-16' />
        </div>
      </div>
      <div className='flex flex-wrap justify-center gap-3'>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className='flex items-center gap-2'>
            <Skeleton className='size-2.5 rounded-full' />
            <Skeleton className='h-3 w-14' />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Plan grid card. */
export function PlanCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-foreground/20 bg-card p-5 shadow-none',
        className
      )}
    >
      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0 flex-1 space-y-2'>
          <Skeleton className='h-5 w-[90%]' />
          <Skeleton className='h-5 w-[60%]' />
        </div>
        <Skeleton className='h-5 w-14 shrink-0 rounded-full' />
      </div>
      <Skeleton className='mt-3 h-3 w-28' />
      <div className='mt-5 flex flex-wrap gap-4'>
        <Skeleton className='h-4 w-20' />
        <Skeleton className='h-4 w-24' />
        <Skeleton className='h-4 w-16' />
      </div>
    </div>
  );
}

/** Compact stat chip used in analytics / sheets. */
export function StatChipSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-foreground/15 bg-card px-3 py-2.5',
        className
      )}
    >
      <Skeleton className='h-2.5 w-16' />
      <Skeleton className='mt-2 h-6 w-12' />
    </div>
  );
}

/** Form field: label + control. */
export function FieldSkeleton({
  className,
  multiline = false
}: {
  className?: string;
  multiline?: boolean;
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <Skeleton className='h-3.5 w-24' />
      <Skeleton className={cn('w-full rounded-lg', multiline ? 'h-24' : 'h-10')} />
    </div>
  );
}
