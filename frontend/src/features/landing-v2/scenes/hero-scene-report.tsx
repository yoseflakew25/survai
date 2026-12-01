import type { CSSProperties } from 'react';
import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  brandMetaChipClass,
  compactCtaClass,
  panelHeaderToneClass,
  primaryCtaClass,
  quietActionClass,
  sectionIndexClass,
  softActionClass
} from '@/components/survai-panel';
import { HERO_DEMO } from '@/features/landing-v2/hero-workflow-data';
import { cn } from '@/lib/utils';

export function HeroSceneReport() {
  const report = HERO_DEMO.report;
  const chat = report.chat;

  return (
    <div
      className='hw-mock pointer-events-none select-none'
      data-scene='report'
      aria-hidden='true'
    >
      <div className='grid h-full min-h-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)]'>
        <div className='min-w-0 space-y-3 overflow-hidden'>
          <div className='hw-panel-enter'>
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='brand'
                title={
                  <div className='min-w-0'>
                    <h3 className='font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl'>
                      {report.title}
                    </h3>
                    <div className='mt-2.5 flex flex-wrap items-center gap-1.5 leading-none'>
                      {report.chips.map((chip) => (
                        <span key={chip.label} className={brandMetaChipClass}>
                          {chip.icon === 'date' ? (
                            <Icons.calendar className='size-3 shrink-0 opacity-80' />
                          ) : chip.icon === 'model' ? (
                            <Icons.sparkles className='size-3 shrink-0 opacity-80' />
                          ) : chip.icon === 'words' ? (
                            <Icons.page className='size-3 shrink-0 opacity-80' />
                          ) : chip.icon === 'snap' ? (
                            <Icons.check
                              className='size-3 shrink-0 opacity-80'
                              strokeWidth={2.5}
                            />
                          ) : null}
                          {chip.label}
                        </span>
                      ))}
                    </div>
                  </div>
                }
              />
              <SurvaiPanelBody className='py-3'>
                <div className='grid grid-cols-2 gap-2 xl:grid-cols-4'>
                  <span
                    className={cn(
                      primaryCtaClass,
                      'hw-cta-shimmer inline-flex h-8 w-full items-center justify-center gap-1.5 px-3 text-xs font-medium'
                    )}
                  >
                    <Icons.fileTypePdf className='size-3' />
                    {report.exports[0]}
                  </span>
                  <span
                    className={cn(
                      compactCtaClass,
                      'inline-flex w-full items-center justify-center gap-1.5'
                    )}
                  >
                    <Icons.page className='size-3' />
                    {report.exports[1]}
                  </span>
                  <span
                    className={cn(
                      quietActionClass,
                      'inline-flex w-full items-center justify-center gap-1.5'
                    )}
                  >
                    <Icons.fileZip className='size-3' />
                    {report.exports[2]}
                  </span>
                  <span
                    className={cn(
                      softActionClass,
                      'inline-flex w-full items-center justify-center gap-1.5'
                    )}
                  >
                    <Icons.sparkles className='size-3' />
                    {report.exports[3]}
                  </span>
                </div>
              </SurvaiPanelBody>
            </SurvaiPanel>
          </div>

          {report.sections.map((section, i) => (
            <div
              key={section.title}
              className='hw-panel-enter'
              style={{ ['--i' as string]: i + 1 } as CSSProperties}
            >
              <SurvaiPanel>
                <div
                  className={cn(
                    panelHeaderToneClass.soft,
                    'flex items-center justify-between gap-3 px-4 py-3 sm:px-5'
                  )}
                >
                  <div className='flex min-w-0 items-center gap-3'>
                    <span className={sectionIndexClass}>{section.index}</span>
                    <div className='min-w-0'>
                      <h4 className='text-sm font-bold tracking-tight text-foreground'>
                        {section.title}
                      </h4>
                      <p className='text-xs text-muted-foreground'>
                        {section.words} words
                      </p>
                    </div>
                  </div>
                </div>
                <SurvaiPanelBody compact className='space-y-2'>
                  <ul className='space-y-2'>
                    {section.bullets.map((bullet, bi) => (
                      <li
                        key={bullet}
                        className='hw-stagger flex gap-2.5 text-sm leading-relaxed text-foreground'
                        style={
                          { ['--i' as string]: bi + i * 2 } as CSSProperties
                        }
                      >
                        <span className='mt-2 size-1.5 shrink-0 bg-primary' />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </SurvaiPanelBody>
              </SurvaiPanel>
            </div>
          ))}
        </div>

        <aside className='hidden min-h-0 overflow-hidden sm:flex sm:flex-col'>
          <div
            className='hw-panel-enter flex min-h-0 flex-1 flex-col'
            style={{ ['--i' as string]: 2 } as CSSProperties}
          >
            <SurvaiPanel className='flex min-h-0 flex-1 flex-col'>
              <SurvaiPanelHeader
                tone='soft'
                title='Report chat'
                subtitle='Ask about grounded findings'
              />
              <div className='flex min-h-0 flex-1 flex-col bg-muted/15'>
                <div className='min-h-0 flex-1 space-y-3 overflow-hidden px-3 py-3'>
                  <div className='flex flex-wrap gap-1.5'>
                    {chat.starters.map((s, i) => (
                      <span
                        key={s}
                        className='hw-stagger border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground'
                        style={{ ['--i' as string]: i } as CSSProperties}
                      >
                        {s}
                      </span>
                    ))}
                  </div>

                  <div
                    className='hw-stagger ml-auto max-w-[92%] border border-foreground/20 bg-foreground px-3 py-2 text-sm text-background'
                    style={{ ['--i' as string]: 4 } as CSSProperties}
                  >
                    {chat.user}
                  </div>

                  <div
                    className='hw-stagger max-w-[95%] space-y-2 border border-border bg-card px-3 py-2.5'
                    style={{ ['--i' as string]: 5 } as CSSProperties}
                  >
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='inline-flex items-center gap-1 border border-border bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase'>
                        <Icons.sparkles className='size-2.5' />
                        {chat.badge}
                      </span>
                      {chat.metrics.map((m) => (
                        <span
                          key={m}
                          className='border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground'
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                    <p className='text-sm leading-relaxed text-foreground'>
                      {chat.assistant}
                      <span className='hw-caret' aria-hidden='true' />
                    </p>
                  </div>

                  <div className='hw-typing flex gap-1 px-1' aria-hidden='true'>
                    <i />
                    <i />
                    <i />
                  </div>
                </div>

                <div className='flex items-center gap-2 border-t border-border bg-card px-3 py-2.5'>
                  <p className='min-w-0 flex-1 truncate text-sm text-muted-foreground'>
                    Ask about these results…
                    <span className='hw-caret' aria-hidden='true' />
                  </p>
                  <span className='inline-flex size-9 shrink-0 items-center justify-center border border-foreground bg-foreground text-background'>
                    <Icons.send className='size-3.5' />
                  </span>
                </div>
              </div>
            </SurvaiPanel>
          </div>
        </aside>
      </div>
    </div>
  );
}
