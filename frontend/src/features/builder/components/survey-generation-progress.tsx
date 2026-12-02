'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { SurveyActivityCard } from '@/features/surveys/components/survey-activity-card';
import {
  getActivityScript,
  SURVEY_GENERATION_STAGES,
  type ActivityStage
} from '@/features/surveys/lib/activity-scripts';
import {
  localizeActivityEyebrow,
  localizeActivityScript
} from '@/features/surveys/lib/localize-activity';

export type SurveyGenerationStage = ActivityStage;

export { SURVEY_GENERATION_STAGES };

const TOOL_LABELS: Record<string, string> = {
  get_organization_profile: 'organization profile',
  list_org_survey_outlines: 'other survey outlines',
  retrieve_knowledge: 'org knowledge'
};

const LIVE_STAGE_META: Record<
  string,
  { id: string; label: string; detail: string; progress: number }
> = {
  planning: {
    id: 'planning',
    label: 'Deciding context tools',
    detail: 'Choosing org profile, outlines, or knowledge to fetch…',
    progress: 18
  },
  tools: {
    id: 'tools',
    label: 'Gathering context',
    detail: 'Running a builder agent tool…',
    progress: 40
  },
  generating: {
    id: 'generating',
    label: 'Drafting the questionnaire',
    detail: 'Writing sections and questions from your plan…',
    progress: 72
  },
  applying: {
    id: 'applying',
    label: 'Saving the draft',
    detail: 'Replacing survey sections and injecting identity fields…',
    progress: 92
  }
};

export function useSurveyGenerationStages(active: boolean) {
  void active;
  return {
    stageIndex: 0,
    progress: 0,
    stages: SURVEY_GENERATION_STAGES,
    current: SURVEY_GENERATION_STAGES[0]
  };
}

type SurveyGenerationProgressProps = {
  active: boolean;
  goalPreview?: string;
  className?: string;
  /** Live SSE stage from `/generate/stream` (planning|tools|generating|applying). */
  liveStage?: string | null;
  liveTool?: string | null;
};

/**
 * Same instrument loading card as publish / generate plan.
 * When liveStage is set, progress follows the builder agent instead of timed fake stages.
 */
export function SurveyGenerationProgress({
  active,
  goalPreview,
  className,
  liveStage = null,
  liveTool = null
}: SurveyGenerationProgressProps) {
  const t = useTranslations('activity');
  const script = useMemo(() => {
    const base = localizeActivityScript(
      'generate-survey',
      getActivityScript('generate-survey'),
      t
    );
    if (!liveStage) return base;

    const meta = LIVE_STAGE_META[liveStage] ?? LIVE_STAGE_META.planning;
    const toolLabel =
      liveStage === 'tools' && liveTool
        ? TOOL_LABELS[liveTool] ?? liveTool
        : null;
    const current: ActivityStage = {
      id: meta.id,
      label: toolLabel ? `Fetching ${toolLabel}` : meta.label,
      detail: toolLabel
        ? `Builder agent tool: ${toolLabel}…`
        : meta.detail,
      progress: meta.progress,
      afterMs: 0
    };
    const prior = Object.values(LIVE_STAGE_META)
      .filter((s) => s.progress < meta.progress)
      .map((s) => ({
        id: s.id,
        label: s.label,
        detail: s.detail,
        progress: s.progress,
        afterMs: 0
      }));
    return {
      ...base,
      stages: [...prior, current]
    };
  }, [liveStage, liveTool, t]);

  return (
    <SurveyActivityCard
      script={script}
      active={active}
      eyebrow={localizeActivityEyebrow('generate-survey', t)}
      previewText={goalPreview}
      className={className}
    />
  );
}
