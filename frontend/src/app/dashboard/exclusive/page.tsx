'use client';

import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';

export default function ExclusivePage() {
  return (
    <PageContainer
      pageTitle='Exclusive Area'
      pageDescription='This page contains exclusive features for Pro plan organizations.'
    >
      <SurvaiPanel>
        <SurvaiPanelHeader
          icon={<Icons.badgeCheck className='size-3.5' />}
          title='Welcome to the Exclusive Page'
          subtitle='Plan-based access control will be available when you connect a real authentication provider with subscription management.'
        />
        <SurvaiPanelBody>
          <p className='text-lg font-medium text-foreground'>Have a wonderful day!</p>
        </SurvaiPanelBody>
      </SurvaiPanel>
    </PageContainer>
  );
}
