'use client';

import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import MultiStepProductForm from './multi-step-product-form';

export default function FormsShowcasePage() {
  return (
    <div className='max-w-2xl'>
      <SurvaiPanel>
        <SurvaiPanelHeader
          title='Multi-Step Form'
          subtitle='Wizard pattern with step validation and review.'
        />
        <SurvaiPanelBody>
          <MultiStepProductForm />
        </SurvaiPanelBody>
      </SurvaiPanel>
    </div>
  );
}
