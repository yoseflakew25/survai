'use client';

import PageContainer from '@/components/layout/page-container';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  brandCtaClass,
  quietActionClass
} from '@/components/survai-panel';
import { billingInfoContent } from '@/config/infoconfig';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

const PLANS = [
  {
    name: 'Free',
    price: '$0',
    period: 'forever',
    description: 'For individuals and small teams getting started.',
    features: ['Up to 3 team members', 'Basic features', 'Community support'],
    current: true
  },
  {
    name: 'Pro',
    price: '$29',
    period: '/month',
    description: 'For growing teams that need more power.',
    features: [
      'Unlimited team members',
      'All features',
      'Priority support',
      'Advanced analytics'
    ],
    current: false
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For organizations with advanced needs.',
    features: [
      'Everything in Pro',
      'Custom integrations',
      'Dedicated support',
      'SLA guarantee'
    ],
    current: false
  }
];

export default function BillingPage() {
  const { user } = useAuth();

  return (
    <PageContainer
      infoContent={billingInfoContent}
      pageTitle='Billing & Plans'
      pageDescription={`Manage your subscription and usage limits for ${user?.organizationName || 'your workspace'}`}
    >
      <div className='space-y-4'>
        <Alert className='rounded-lg border-foreground/20'>
          <Icons.info className='h-4 w-4' />
          <AlertDescription>
            This is a demo billing page. Connect a real payment provider to enable
            subscriptions.
          </AlertDescription>
        </Alert>

        <div className='grid gap-3 md:grid-cols-3'>
          {PLANS.map((plan) => (
            <SurvaiPanel
              key={plan.name}
              variant={plan.current ? 'soft' : 'default'}
              className={cn(plan.current && 'border-foreground/30')}
            >
              <SurvaiPanelHeader
                title={plan.name}
                subtitle={plan.description}
                badge={
                  plan.current ? (
                    <span className='rounded-lg border border-foreground/20 bg-brand px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'>
                      Current
                    </span>
                  ) : null
                }
              />
              <SurvaiPanelBody className='space-y-4'>
                <div>
                  <span className='font-display text-3xl font-bold tracking-[-0.04em]'>
                    {plan.price}
                  </span>
                  <span className='ml-1 text-sm text-muted-foreground'>
                    {plan.period}
                  </span>
                </div>
                <ul className='space-y-2 text-sm'>
                  {plan.features.map((feature) => (
                    <li key={feature} className='flex items-center gap-2'>
                      <Icons.check className='size-4 shrink-0 text-foreground' />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  className={cn(
                    'w-full',
                    plan.current ? quietActionClass : brandCtaClass
                  )}
                  disabled={plan.current}
                >
                  {plan.current ? 'Current Plan' : 'Upgrade'}
                </Button>
              </SurvaiPanelBody>
            </SurvaiPanel>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
