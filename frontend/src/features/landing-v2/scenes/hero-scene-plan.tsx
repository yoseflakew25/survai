import type { CSSProperties, ReactNode } from 'react';
import { Icons } from '@/components/icons';
import {
  SurvaiBrandCard,
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  SurvaiRailRow,
  onMintCtaClass,
  planFieldControlClass,
  planFieldLabelClass,
  quietActionClass,
  softActionClass
} from '@/components/survai-panel';
import { HERO_DEMO } from '@/features/landing-v2/hero-workflow-data';
import { cn } from '@/lib/utils';

function CountBadge({ count }: { count: number }) {
  return (
    <span className='inline-flex h-6 min-w-6 items-center justify-center rounded-none border border-foreground/20 bg-primary px-1.5 font-mono text-[11px] font-semibold tabular-nums text-primary-foreground'>
      {count}
    </span>
  );
}

function PlanSubsection({
  title,
  subtitle,
  count,
  children
}: {
  title: string;
  subtitle?: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className='space-y-2.5'>
      <div className='flex items-start justify-between gap-3 border-b border-border pb-2'>
        <div className='min-w-0'>
          <h4 className='text-sm font-bold tracking-tight text-foreground'>
            {title}
          </h4>
          {subtitle ? (
            <p className='mt-0.5 text-xs leading-snug text-muted-foreground'>
              {subtitle}
            </p>
          ) : null}
        </div>
        <CountBadge count={count} />
      </div>
      {children}
    </section>
  );
}

function StaticListRow({
  index,
  children,
  delay
}: {
  index: number;
  children: ReactNode;
  delay: number;
}) {
  return (
    <li
      className='hw-stagger flex items-start gap-2.5 border border-border bg-background px-2.5 py-2'
      style={{ ['--i' as string]: delay } as CSSProperties}
    >
      <span className='flex size-6 shrink-0 items-center justify-center border border-foreground/20 bg-primary font-mono text-[10px] font-bold text-primary-foreground'>
        {index}
      </span>
      <span className='min-w-0 flex-1 text-sm font-medium leading-snug text-foreground'>
        {children}
      </span>
    </li>
  );
}

export function HeroScenePlan() {
  return (
    <div
      className='hw-mock pointer-events-none select-none'
      data-scene='plan'
      aria-hidden='true'
    >
      <div className='grid h-full min-h-0 gap-3 lg:grid-cols-12'>
        <div className='min-w-0 space-y-3 overflow-hidden lg:col-span-7'>
          <div className='hw-panel-enter'>
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='soft'
                icon={<Icons.plan className='size-3.5' />}
                title='Research plan'
                subtitle='AI draft · editing'
                badge={
                  <span className='inline-flex items-center gap-1.5 border border-border bg-card px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-foreground'>
                    <Icons.sparkles className='size-3 text-foreground' />
                    AI
                  </span>
                }
              />
              <SurvaiPanelBody compact className='space-y-3'>
                <div className='space-y-1.5'>
                  <label className={planFieldLabelClass}>Survey title</label>
                  <p
                    className={cn(
                      planFieldControlClass,
                      'px-3 py-2.5 text-base font-semibold leading-snug'
                    )}
                  >
                    {HERO_DEMO.titleExample}
                  </p>
                </div>
                <div className='space-y-1.5'>
                  <div className='flex items-baseline justify-between gap-2'>
                    <label className={planFieldLabelClass}>Research goal</label>
                    <span className='shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground'>
                      {HERO_DEMO.goalChars} / {HERO_DEMO.goalMax}
                    </span>
                  </div>
                  <p
                    className={cn(
                      planFieldControlClass,
                      'hw-typewriter px-3 py-3 text-sm leading-relaxed'
                    )}
                  >
                    <span className='hw-typewriter-text'>{HERO_DEMO.goal}</span>
                    <span className='hw-caret' aria-hidden='true' />
                  </p>
                </div>
                <p className='text-xs leading-relaxed text-muted-foreground'>
                  Keep the goal concrete — who, where, and what decision this
                  survey should unlock.
                </p>
              </SurvaiPanelBody>
            </SurvaiPanel>
          </div>

          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 1 } as CSSProperties}
          >
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='soft'
                title='Plan blueprint'
                subtitle='Objectives, questions, audience, and sections'
              />
              <SurvaiPanelBody compact className='space-y-5'>
                <PlanSubsection
                  title='Objectives'
                  subtitle='What success looks like'
                  count={HERO_DEMO.objectives.length}
                >
                  <ul className='space-y-1.5'>
                    {HERO_DEMO.objectives.map((item, i) => (
                      <StaticListRow key={item} index={i + 1} delay={i}>
                        {item}
                      </StaticListRow>
                    ))}
                  </ul>
                </PlanSubsection>

                <PlanSubsection
                  title='Research questions'
                  subtitle='What you need answered'
                  count={HERO_DEMO.researchQuestions.length}
                >
                  <ul className='space-y-1.5'>
                    {HERO_DEMO.researchQuestions.map((item, i) => (
                      <StaticListRow key={item} index={i + 1} delay={i + 3}>
                        {item}
                      </StaticListRow>
                    ))}
                  </ul>
                </PlanSubsection>

                <PlanSubsection
                  title='Target respondents'
                  subtitle='Who you will reach'
                  count={HERO_DEMO.audience.length}
                >
                  <ul className='space-y-1.5'>
                    {HERO_DEMO.audience.map((item, i) => (
                      <StaticListRow key={item} index={i + 1} delay={i + 6}>
                        {item}
                      </StaticListRow>
                    ))}
                  </ul>
                </PlanSubsection>

                <PlanSubsection
                  title='Proposed sections'
                  subtitle='Questionnaire structure'
                  count={HERO_DEMO.sections.length}
                >
                  <ul className='space-y-1.5'>
                    {HERO_DEMO.sections.map((section, i) => (
                      <li
                        key={section.title}
                        className='hw-stagger flex items-center justify-between gap-3 border border-border bg-background px-2.5 py-2'
                        style={{ ['--i' as string]: i + 8 } as CSSProperties}
                      >
                        <div className='min-w-0'>
                          <p className='text-sm font-semibold text-foreground'>
                            {section.title}
                          </p>
                          <p className='text-xs text-muted-foreground'>
                            {section.description}
                          </p>
                        </div>
                        <span className='shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground'>
                          {section.count}q · {section.required} req
                        </span>
                      </li>
                    ))}
                  </ul>
                </PlanSubsection>
              </SurvaiPanelBody>
            </SurvaiPanel>
          </div>
        </div>

        <aside className='hidden min-w-0 space-y-3 overflow-hidden sm:block lg:col-span-5'>
          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 2 } as CSSProperties}
          >
            <SurvaiBrandCard
              title='Ready when you are'
              description='Brief is complete — generate the questionnaire next.'
            >
              <ul className='space-y-1.5'>
                {HERO_DEMO.readiness.map((item) => (
                  <SurvaiRailRow
                    key={item.label}
                    active={item.done}
                    icon={
                      item.done ? (
                        <Icons.check className='size-3.5' strokeWidth={2.5} />
                      ) : (
                        <span className='size-1.5 bg-current opacity-50' />
                      )
                    }
                    trailing={
                      <span className='font-mono text-xs tabular-nums text-muted-foreground'>
                        {item.trailing}
                      </span>
                    }
                  >
                    {item.label}
                  </SurvaiRailRow>
                ))}
              </ul>
              <div
                className={cn(
                  onMintCtaClass,
                  'hw-cta-shimmer flex w-full items-center justify-between px-4'
                )}
              >
                <span className='inline-flex items-center gap-2'>
                  <Icons.sparkles className='size-4' />
                  Generate questions
                </span>
                <Icons.arrowRight className='size-4' />
              </div>
            </SurvaiBrandCard>
          </div>

          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 3 } as CSSProperties}
          >
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='soft'
                icon={<Icons.forms className='size-3.5' />}
                title='Quick actions'
                subtitle='Save, undo, and regenerate'
              />
              <SurvaiPanelBody compact className='grid grid-cols-2 gap-2'>
                <span className={cn(quietActionClass, 'justify-center')}>
                  Undo
                </span>
                <span className={cn(quietActionClass, 'justify-center')}>
                  Redo
                </span>
                <span className={cn(softActionClass, 'justify-center')}>
                  <Icons.check className='size-3.5' />
                  Save
                </span>
                <span className={cn(softActionClass, 'justify-center')}>
                  <Icons.sparkles className='size-3.5' />
                  Regenerate
                </span>
              </SurvaiPanelBody>
            </SurvaiPanel>
          </div>
        </aside>
      </div>
    </div>
  );
}
