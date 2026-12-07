import React from 'react';
import { Card, CardContent, CardHeader } from './ui/card';
import { Skeleton } from './ui/skeleton';
import { FieldSkeleton } from './ui/skeleton-patterns';

export default function FormCardSkeleton() {
  return (
    <Card className='mx-auto w-full overflow-hidden'>
      <CardHeader className='border-b border-border bg-brand-wash'>
        <Skeleton className='h-6 w-48' />
        <Skeleton className='mt-2 h-3.5 w-64 max-w-full' />
      </CardHeader>
      <CardContent className='space-y-8 pt-6'>
        <div className='space-y-3'>
          <Skeleton className='h-3.5 w-20' />
          <div className='flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-foreground/20 bg-muted/30 px-4 py-10'>
            <Skeleton className='size-10 rounded-lg' />
            <Skeleton className='h-3.5 w-40' />
            <Skeleton className='h-3 w-56' />
          </div>
        </div>

        <div className='grid grid-cols-1 gap-6 md:grid-cols-2'>
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
        </div>

        <FieldSkeleton multiline />

        <div className='flex items-center gap-3 border-t border-border pt-6'>
          <Skeleton className='h-10 w-28 rounded-lg' />
          <Skeleton className='h-10 w-20 rounded-lg' />
        </div>
      </CardContent>
    </Card>
  );
}
