import type { CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';
import {
  SurvaiBrandCard,
  SurvaiPanel,
  SurvaiPanelHeader,
  SurvaiRailRow,
  brandCtaClass,
  onMintCtaClass,
  onMintSoftActionClass,
  panelHeaderToneClass,
  questionMetaBadgeRowClass,
  questionOptionChipClass,
  sectionIndexClass
} from '@/components/survai-panel';
import { HERO_DEMO } from '@/features/landing-v2/hero-workflow-data';
import { cn } from '@/lib/utils';

export function HeroSceneQuestions() {
  const qs = HERO_DEMO.questions;
  const rail = HERO_DEMO.reviewRail;

  return (
    <div
      className='hw-mock pointer-events-none select-none'
      data-scene='questions'
      aria-hidden='true'
    >
      <div className='grid h-full min-h-0 gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(16rem,22rem)]'>
        <div className='min-w-0 space-y-3 overflow-hidden'>
          <div className='hw-panel-enter'>
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='brand'
                title={
                  <div className='min-w-0'>
                    <h3 className='font-display text-lg font-bold tracking-tight text-foreground sm:text-xl'>
                      {HERO_DEMO.surveyTitle}
                    </h3>
                    <p className='mt-0.5 text-sm font-medium text-muted-foreground'>
                      {HERO_DEMO.surveyDescription}
                    </p>
                  </div>
                }
                badge={
                  <Badge variant='soft' className='h-8 gap-1.5'>
                    <span className='hw-pulse-dot size-1.5 rounded-none bg-foreground' />
                    Draft
                  </Badge>
                }
                actions={
                  <span
                    className={cn(
                      brandCtaClass,
                      'inline-flex h-9 items-center gap-1.5 px-3 text-xs'
                    )}
                  >
                    <Icons.collect className='size-3.5' />
                    Collect
                  </span>
                }
              />
            </SurvaiPanel>
          </div>

          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 1 } as CSSProperties}
          >
            <SurvaiPanel>
              <div
                className={cn(
                  panelHeaderToneClass.soft,
                  'flex items-center justify-between gap-3 px-4 py-3 sm:px-5'
                )}
              >
                <div className='min-w-0'>
                  <h4 className='text-sm font-bold tracking-tight text-foreground'>
                    {HERO_DEMO.questionsSection.title}
                  </h4>
                  <p className='text-xs text-muted-foreground'>
                    {HERO_DEMO.questionsSection.subtitle}
                  </p>
                </div>
                <span className='inline-flex items-center gap-1.5 border border-border bg-card px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide'>
                  <span className='hw-pulse-dot size-1.5 rounded-full bg-[color-mix(in_srgb,var(--brand)_85%,#0f9f5c)]' />
                  AI review scanning
                </span>
              </div>

              <div className='divide-y divide-border'>
                {qs.map((q, i) => (
                  <article
                    key={q.prompt}
                    className={cn(
                      'hw-stagger relative flex items-start gap-3 px-4 py-3.5 sm:px-5',
                      i === 0 && 'hw-q-hot bg-brand-soft/50'
                    )}
                    style={{ ['--i' as string]: i } as CSSProperties}
                  >
                    {i === 0 ? (
                      <span className='hw-scan-line' aria-hidden='true' />
                    ) : null}
                    <span className={cn(sectionIndexClass, 'mt-0.5')}>
                      {q.index}
                    </span>
                    <div className='min-w-0 flex-1 space-y-2.5'>
                      <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4'>
                        <div className='min-w-0 flex-1'>
                          <p className='text-base font-semibold leading-snug tracking-tight text-foreground'>
                            {q.prompt}
                          </p>
                          {q.help ? (
                            <p className='mt-1 text-sm font-medium leading-relaxed text-muted-foreground'>
                              {q.help}
                            </p>
                          ) : null}
                        </div>
                        <div className={questionMetaBadgeRowClass}>
                          {q.findings > 0 ? (
                            <Badge
                              variant='destructive'
                              className='h-8 px-3 font-sans normal-case tracking-normal'
                            >
                              {q.findings} open
                            </Badge>
                          ) : null}
                          <Badge variant='meta' className='gap-1.5'>
                            {q.type}
                          </Badge>
                          <Badge variant={q.required ? 'accent' : 'meta'}>
                            {q.required ? 'Required' : 'Optional'}
                          </Badge>
                          {q.ai ? (
                            <Badge variant='soft' className='gap-1'>
                              <Icons.sparkles className='size-3 shrink-0 opacity-80' />
                              AI
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      {q.options.length > 0 ? (
                        <ul className='flex flex-wrap gap-1.5'>
                          {q.options.map((opt) => (
                            <li key={opt} className={questionOptionChipClass}>
                              <span className='size-1.5 shrink-0 bg-primary/70' />
                              {opt}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>

              <div className='border-t border-border px-4 py-3 sm:px-5'>
                <span className='inline-flex h-9 w-full items-center justify-center gap-2 border border-dashed border-border bg-muted/20 text-sm font-semibold text-muted-foreground'>
                  <span className={sectionIndexClass}>+</span>
                  Add question
                </span>
              </div>
            </SurvaiPanel>
          </div>
        </div>

        <aside className='hidden min-w-0 space-y-3 overflow-hidden sm:block'>
          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 2 } as CSSProperties}
          >
            <SurvaiBrandCard
              title='Review rail'
              description='Quality checks before you open collection.'
            >
              <ul className='space-y-1.5'>
                <SurvaiRailRow
                  active
                  icon={<Icons.forms className='size-3.5' />}
                  trailing={
                    <span className='font-mono text-xs tabular-nums text-muted-foreground'>
                      {rail.questionTotal}
                    </span>
                  }
                >
                  Questions · {rail.sectionTotal} sections
                </SurvaiRailRow>
                <SurvaiRailRow
                  active
                  icon={<Icons.warning className='size-3.5' />}
                  trailing={
                    <span className='font-mono text-xs tabular-nums text-muted-foreground'>
                      2
                    </span>
                  }
                >
                  {rail.status}
                </SurvaiRailRow>
              </ul>

              <div className='space-y-2 border border-foreground/15 bg-background px-2.5 py-2.5'>
                {(
                  [
                    ['Clarity', rail.clarityPct, rail.clarity],
                    ['Bias risk', rail.biasPct, `${rail.biasPct}%`],
                    ['Length', rail.lengthPct, `${rail.lengthPct}%`]
                  ] as const
                ).map(([label, pct, value]) => (
                  <div key={label} className='space-y-1'>
                    <div className='flex items-center justify-between gap-2 text-xs'>
                      <span className='font-medium text-foreground'>{label}</span>
                      <em className='font-mono not-italic tabular-nums text-muted-foreground'>
                        {value}
                      </em>
                    </div>
                    <span className='hw-score-track block h-1.5 overflow-hidden border border-border bg-muted/40'>
                      <i
                        className='hw-score-fill block h-full bg-primary'
                        style={{ ['--w' as string]: `${pct}%` } as CSSProperties}
                      />
                    </span>
                  </div>
                ))}
              </div>

              <div className='flex items-start gap-2 border border-foreground/15 bg-background px-2.5 py-2 text-xs leading-snug text-foreground'>
                <span className='hw-pulse-dot mt-1 size-1.5 shrink-0 bg-destructive' />
                <span>{rail.findingPreview}</span>
              </div>

              <div className={cn(onMintSoftActionClass, 'w-full justify-center')}>
                Review findings
              </div>
              <div
                className={cn(
                  onMintCtaClass,
                  'hw-cta-shimmer flex w-full items-center justify-between px-4'
                )}
              >
                <span className='inline-flex items-center gap-2'>
                  <Icons.sparkles className='size-4' />
                  Run review
                </span>
                <Icons.arrowRight className='size-4' />
              </div>
            </SurvaiBrandCard>
          </div>
        </aside>
      </div>
    </div>
  );
}
