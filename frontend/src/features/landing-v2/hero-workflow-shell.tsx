import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
  HERO_DEMO,
  HERO_PILL_TABS,
  type HeroWorkflowStageId
} from '@/features/landing-v2/hero-workflow-data';

type Props = {
  activeStage: HeroWorkflowStageId;
  children: ReactNode;
  className?: string;
};

export function HeroWorkflowShell({ activeStage, children, className }: Props) {
  const live = activeStage === 'collect' || activeStage === 'report';

  return (
    <div className={cn('hw-shell', className)}>
      <div className='hw-chrome' aria-hidden='true'>
        <div className='hw-chrome-dots'>
          <i />
          <i />
          <i />
        </div>
        <span className='hw-chrome-title'>Survai · workspace</span>
        <span className='hw-chrome-meta'>{HERO_DEMO.org}</span>
        <span className='hw-chrome-pill'>{HERO_DEMO.savedAgo}</span>
      </div>

      <nav className='hw-pills' aria-hidden='true'>
        {HERO_PILL_TABS.map((tab) => {
          const isActive = tab.stage === activeStage;
          return (
            <span
              key={tab.id}
              className={cn('hw-pill', isActive && 'is-active')}
            >
              <span className='hw-pill-num'>{tab.num}</span>
              <span className='hw-pill-label'>{tab.label}</span>
              {isActive ? <span className='hw-pill-underline' /> : null}
            </span>
          );
        })}
      </nav>

      <div className='hw-titlebar' aria-hidden='true'>
        <div className='hw-titlebar-main'>
          <p className='hw-survey-title'>{HERO_DEMO.surveyTitle}</p>
          <div className='hw-titlebar-meta'>
            <span>{HERO_DEMO.surveyId}</span>
            <span>{HERO_DEMO.version}</span>
            <span>{HERO_DEMO.language}</span>
          </div>
        </div>
        <div className='hw-titlebar-actions'>
          <span className={cn('hw-status', live ? 'is-live' : 'is-draft')}>
            {live ? HERO_DEMO.statusLive : HERO_DEMO.statusDraft}
          </span>
          <span className='hw-mini-btn is-ghost'>Share</span>
          <span className='hw-mini-btn is-dark'>
            {activeStage === 'plan'
              ? 'Generate'
              : activeStage === 'questions'
                ? 'Collect'
                : activeStage === 'collect'
                  ? 'Respondents'
                  : 'Export'}
          </span>
        </div>
      </div>

      <div className='hw-canvas'>{children}</div>
    </div>
  );
}
