'use client';

import { SurveyActivityProgress } from '@/features/surveys/components/survey-activity-progress';
import { SurveyActivitySpinner } from '@/features/surveys/components/survey-activity-spinner';
import type { SurveyActivityScript } from '@/features/surveys/lib/activity-scripts';
import { cn } from '@/lib/utils';

type SurveyActivityCardProps = {
  script: SurveyActivityScript;
  active: boolean;
  eyebrow: string;
  previewText?: string;
  className?: string;
};

/**
 * Shared loading card — mint hero band + theme-aware instrument sheet
 * (publish, generate plan/questions, collect).
 */
export function SurveyActivityCard({
  script,
  active,
  eyebrow,
  previewText,
  className
}: SurveyActivityCardProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-none border border-border bg-card shadow-none',
        className
      )}
      role='status'
      aria-live='polite'
      aria-busy={active}
    >
      <div className='relative border-b border-brand-foreground/15 bg-brand text-brand-foreground'>
        <div
          className='pointer-events-none absolute inset-0 opacity-[0.2]'
          aria-hidden
          style={{
            backgroundImage:
              'linear-gradient(to right, color-mix(in srgb, var(--brand-foreground) 12%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-foreground) 12%, transparent) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
            maskImage:
              'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)'
          }}
        />

        <div className='relative flex flex-col items-center px-5 pt-6 pb-5 text-center sm:px-6'>
          <p className='mb-4 font-mono text-xs font-semibold tracking-[0.16em] text-brand-foreground/70 uppercase'>
            {eyebrow}
          </p>

          <SurveyActivitySpinner className='mb-4 text-brand-foreground' />

          <h2 className='font-display text-2xl font-extrabold tracking-[-0.03em] text-brand-foreground sm:text-3xl'>
            {script.title}
          </h2>
          <p className='mt-2 max-w-[20rem] text-sm leading-relaxed text-brand-foreground/80'>
            {script.intro}
          </p>
        </div>
      </div>

      <div className='bg-card px-4 py-3.5 sm:px-5'>
        <SurveyActivityProgress
          active={active}
          stages={script.stages}
          intro={script.intro}
          footer={script.footer}
          previewLabel={script.previewLabel}
          previewText={previewText}
          hideIntro
          variant='instrument'
        />
      </div>
    </div>
  );
}
