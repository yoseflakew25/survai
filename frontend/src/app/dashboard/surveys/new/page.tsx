import { Metadata } from 'next';

import { PlanGeneratorWorkspace } from '@/features/plans/components/plan-generator-workspace';

export const metadata: Metadata = {
  title: 'New Survey Plan',
  description: 'Chat with SurvAI to shape a research goal and generate a survey plan'
};

export default function NewSurveyPlanPage() {
  return (
    <div className='flex h-[calc(100dvh-var(--header-height))] w-full min-h-0 flex-1 flex-col overflow-hidden'>
      <PlanGeneratorWorkspace />
    </div>
  );
}
