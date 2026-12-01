'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
  HERO_WORKFLOW_INTERVAL_MS,
  HERO_WORKFLOW_STAGES,
  type HeroWorkflowStageId
} from '@/features/landing-v2/hero-workflow-data';
import { HeroWorkflowShell } from '@/features/landing-v2/hero-workflow-shell';
import { HeroScenePlan } from '@/features/landing-v2/scenes/hero-scene-plan';
import { HeroSceneQuestions } from '@/features/landing-v2/scenes/hero-scene-questions';
import { HeroSceneCollect } from '@/features/landing-v2/scenes/hero-scene-collect';
import { HeroSceneReport } from '@/features/landing-v2/scenes/hero-scene-report';
import '@/features/landing-v2/hero-workflow.css';

const SCENE_MAP: Record<HeroWorkflowStageId, () => ReactNode> = {
  plan: () => <HeroScenePlan />,
  questions: () => <HeroSceneQuestions />,
  collect: () => <HeroSceneCollect />,
  report: () => <HeroSceneReport />
};

type Props = {
  className?: string;
};

export function HeroWorkflowStage({ className }: Props) {
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_WORKFLOW_STAGES.length);
      setTick((n) => n + 1);
    }, HERO_WORKFLOW_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const activeStage = HERO_WORKFLOW_STAGES[index] ?? 'plan';
  const Scene = SCENE_MAP[activeStage];

  return (
    <div
      className={cn('hw-stage', className)}
      data-reduce-motion={reduceMotion ? '1' : undefined}
    >
      <HeroWorkflowShell activeStage={activeStage}>
        <div
          key={`${activeStage}-${tick}`}
          className='hw-scene-frame is-enter'
          style={
            {
              ['--hw-dwell']: `${HERO_WORKFLOW_INTERVAL_MS}ms`
            } as CSSProperties
          }
        >
          {Scene()}
        </div>
        {reduceMotion ? null : (
          <div className='hw-dwell' aria-hidden='true'>
            <i
              key={`dwell-${tick}`}
              style={{ animationDuration: `${HERO_WORKFLOW_INTERVAL_MS}ms` }}
            />
          </div>
        )}
      </HeroWorkflowShell>
      <span className='sr-only'>
        Animated preview of the Survai survey workflow: plan, questions,
        collect, and report.
      </span>
    </div>
  );
}
