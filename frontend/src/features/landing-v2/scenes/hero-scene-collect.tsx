'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';
import {
  SurvaiBrandCard,
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  onMintCtaClass,
  planFieldControlClass,
  planFieldLabelClass,
  quietActionClass
} from '@/components/survai-panel';
import { HERO_DEMO } from '@/features/landing-v2/hero-workflow-data';
import { cn } from '@/lib/utils';

export function HeroSceneCollect() {
  const demo = HERO_DEMO.collect;
  const [count, setCount] = useState<number>(
    demo.responseDelta[0] ?? demo.quotaUsed
  );
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(demo.quotaUsed);
      return;
    }
    let i = 0;
    setCount(demo.responseDelta[0] ?? demo.quotaUsed);
    const id = window.setInterval(() => {
      i = (i + 1) % demo.responseDelta.length;
      setCount(demo.responseDelta[i] ?? demo.quotaUsed);
      setFlash(true);
      window.setTimeout(() => setFlash(false), 280);
    }, 720);
    return () => window.clearInterval(id);
  }, [demo.quotaUsed, demo.responseDelta]);

  const pct = Math.min(100, Math.round((count / demo.quotaMax) * 100));

  return (
    <div
      className='hw-mock pointer-events-none select-none'
      data-scene='collect'
      aria-hidden='true'
    >
      <div className='grid h-full min-h-0 gap-3 lg:grid-cols-12'>
        <div className='min-w-0 space-y-3 overflow-hidden lg:col-span-7'>
          <div className='hw-panel-enter'>
            <SurvaiPanel>
              <SurvaiPanelHeader
                tone='soft'
                icon={<Icons.collect className='size-3.5' />}
                title='Collection'
                subtitle={demo.subtitle}
                badge={<Badge variant='accent'>{demo.status}</Badge>}
              />
              <SurvaiPanelBody compact className='space-y-3'>
                <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-none border border-border bg-muted/25 px-3 py-2 text-sm'>
                  <p
                    className={cn(
                      'font-semibold tabular-nums',
                      flash && 'hw-flash'
                    )}
                  >
                    {count} / {demo.quotaMax} responses
                  </p>
                  <p className='text-xs text-muted-foreground'>{demo.closes}</p>
                </div>

                <div className='flex items-center gap-2.5 rounded-none border border-border bg-muted/25 px-3 py-2'>
                  <span className='flex size-7 shrink-0 items-center justify-center rounded-none border border-foreground/15 bg-foreground text-background'>
                    <Icons.circleCheck className='size-3.5' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='text-sm font-semibold leading-tight text-foreground'>
                      {demo.liveTitle}
                    </p>
                    <p className='text-xs leading-snug text-muted-foreground'>
                      {demo.liveHint}
                    </p>
                  </div>
                </div>

                <div className='space-y-1.5'>
                  <label className={planFieldLabelClass}>Collection link</label>
                  <div className='flex gap-2'>
                    <p
                      className={cn(
                        planFieldControlClass,
                        'flex h-9 min-w-0 flex-1 items-center truncate px-3 font-mono text-xs sm:text-sm'
                      )}
                    >
                      {demo.url}
                    </p>
                    <span className='inline-flex h-9 shrink-0 items-center gap-1 border border-foreground bg-foreground px-3 text-xs font-semibold text-background'>
                      <Icons.check className='size-3.5' />
                      Copied
                    </span>
                  </div>
                </div>

                <div className='space-y-2 border-t border-border pt-3'>
                  <div className='flex items-center justify-between gap-2'>
                    <p className={planFieldLabelClass}>Share pack</p>
                    <span className='inline-flex h-8 items-center gap-1 border border-border bg-card px-2.5 text-xs font-semibold'>
                      <Icons.page className='size-3.5' />
                      Print sheet
                    </span>
                  </div>
                  <div className='flex items-stretch gap-3'>
                    <div className='hw-qr relative size-28 shrink-0 border border-border bg-background p-2'>
                      <span className='hw-qr-scan' aria-hidden='true' />
                      <div
                        className='grid h-full w-full grid-cols-5 grid-rows-5 gap-0.5'
                        aria-hidden='true'
                      >
                        {Array.from({ length: 25 }, (_, i) => (
                          <span
                            key={i}
                            className={cn(
                              'bg-foreground',
                              [1, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23].includes(
                                i
                              )
                                ? 'opacity-100'
                                : 'opacity-20'
                            )}
                          />
                        ))}
                      </div>
                    </div>
                    <div className='min-w-0 flex-1 space-y-2'>
                      <div>
                        <p className={planFieldLabelClass}>Channel mix</p>
                        <div className='mt-1.5 grid grid-cols-3 gap-1.5'>
                          {demo.channels.map((c, i) => (
                            <div
                              key={c.label}
                              className='hw-stagger border border-border bg-background px-2 py-2 text-center'
                              style={{ ['--i' as string]: i } as CSSProperties}
                            >
                              <b className='block font-mono text-sm tabular-nums'>
                                {c.value}
                              </b>
                              <span className='text-[10px] uppercase tracking-wide text-muted-foreground'>
                                {c.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className='space-y-1'>
                        <div className='flex justify-between text-xs'>
                          <span className='text-muted-foreground'>Quota fill</span>
                          <span className='font-mono tabular-nums'>{pct}%</span>
                        </div>
                        <span className='hw-score-track block h-2 overflow-hidden border border-border bg-muted/40'>
                          <i
                            className='hw-score-fill block h-full bg-brand'
                            style={{ ['--w' as string]: `${pct}%` } as CSSProperties}
                          />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className='border-t border-border pt-3 text-xs leading-snug text-muted-foreground'>
                  Survey structure is locked while collection is live.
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
                title='Collection settings'
                subtitle='Quota and close schedule'
              />
              <SurvaiPanelBody compact className='space-y-3'>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <label className={planFieldLabelClass}>Response quota</label>
                    <p
                      className={cn(
                        planFieldControlClass,
                        'flex h-9 items-center px-3'
                      )}
                    >
                      {demo.quotaField}
                    </p>
                  </div>
                  <div className='space-y-1.5'>
                    <label className={planFieldLabelClass}>
                      Close date & time
                    </label>
                    <p
                      className={cn(
                        planFieldControlClass,
                        'flex h-9 items-center px-3 font-mono text-xs'
                      )}
                    >
                      {demo.closesField}
                    </p>
                  </div>
                </div>
                <span className='inline-flex h-9 items-center border border-border bg-card px-3.5 text-sm font-semibold'>
                  Save settings
                </span>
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
              title='View results'
              description={`Collecting responses · ${count} / ${demo.quotaMax}`}
            >
              <ul className='space-y-1.5'>
                {demo.recent.map((row, i) => (
                  <li
                    key={row.id}
                    className='hw-stagger flex items-center gap-2 border border-foreground/15 bg-background px-2.5 py-2 text-sm'
                    style={{ ['--i' as string]: i } as CSSProperties}
                  >
                    <span className='font-mono text-[11px] font-semibold tabular-nums'>
                      {row.id}
                    </span>
                    <span className='min-w-0 flex-1 truncate font-medium'>
                      {row.place}
                    </span>
                    <em className='shrink-0 text-xs not-italic text-muted-foreground'>
                      {row.ago}
                    </em>
                  </li>
                ))}
              </ul>
              <div
                className={cn(
                  onMintCtaClass,
                  'hw-cta-shimmer flex h-11 w-full items-center justify-between px-4'
                )}
              >
                View respondents
                <Icons.arrowRight className='size-4' />
              </div>
            </SurvaiBrandCard>
          </div>

          <div
            className='hw-panel-enter'
            style={{ ['--i' as string]: 3 } as CSSProperties}
          >
            <SurvaiPanel>
              <SurvaiPanelBody compact className='flex flex-col gap-1.5'>
                <span className={cn(quietActionClass, 'w-full justify-start')}>
                  <Icons.openInNew className='size-3.5' />
                  Preview survey
                </span>
                <span className='inline-flex h-9 w-full items-center justify-start gap-1.5 rounded-none border border-border bg-card px-3.5 text-sm font-semibold text-destructive'>
                  <Icons.close className='size-3.5' />
                  Close survey
                </span>
              </SurvaiPanelBody>
            </SurvaiPanel>
          </div>
        </aside>
      </div>
    </div>
  );
}
