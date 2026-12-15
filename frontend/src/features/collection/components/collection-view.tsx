'use client';

import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { publicSurveyOptions } from '../api/queries';
import { CollectionForm } from './collection-form';
import { Icons } from '@/components/icons';
import { SurvaiLogo } from '@/components/survai-logo';
import '../styles/collection-v2.css';

interface CollectionViewProps {
  versionId: string;
}

export function CollectionView({ versionId }: CollectionViewProps) {
  return <CollectionViewContent versionId={versionId} />;
}

function CollectionViewContent({ versionId }: { versionId: string }) {
  const t = useTranslations('publicCollect');
  const { data: survey } = useSuspenseQuery(publicSurveyOptions(versionId));

  if (!survey) {
    return (
      <CollectionGate
        title={t('unavailable')}
        hint={t('unavailableHint')}
        poweredBy={t('poweredBy')}
      />
    );
  }

  if (!survey.acceptingResponses) {
    return (
      <CollectionGate
        title={t('closed')}
        hint={t('closedHint')}
        poweredBy={t('poweredBy')}
      />
    );
  }

  return <CollectionForm survey={survey} />;
}

function CollectionGate({
  title,
  hint,
  poweredBy
}: {
  title: string;
  hint: string;
  poweredBy: string;
}) {
  return (
    <div className='collect-v2-root'>
      <header className='collect-hdr'>
        <SurvaiLogo className='text-[1.35rem]' />
      </header>
      <main className='collect-done'>
        <div className='collect-done-panel' style={{ marginTop: 0 }}>
          <div
            className='collect-done-panel-body'
            style={{
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              padding: '40px 28px'
            }}
          >
            <div className='collect-done-panel-icon' aria-hidden='true'>
              <Icons.lock />
            </div>
            <div className='min-w-0'>
              <p
                className='collect-done-panel-title'
                style={{ fontSize: '1.125rem' }}
              >
                {title}
              </p>
              <p className='collect-done-panel-copy'>{hint}</p>
            </div>
          </div>
        </div>
        <p className='collect-powered'>
          {poweredBy}{' '}
          <span>
            surv<span className='ai'>ai</span>
          </span>
        </p>
      </main>
    </div>
  );
}

export function CollectionLoading() {
  return (
    <div className='collect-v2-root'>
      <header className='collect-hdr'>
        <SurvaiLogo className='text-[1.35rem]' />
      </header>
      <div className='collect-track' aria-hidden='true'>
        <span style={{ width: '12%' }} />
      </div>
      <main className='collect-main'>
        <div className='collect-hero' aria-hidden='true'>
          <div className='collect-skel collect-skel-lg' />
          <div className='collect-skel collect-skel-md' />
          <div className='collect-hero-meta'>
            <span className='collect-chip' style={{ width: 88, height: 28 }} />
            <span className='collect-chip' style={{ width: 96, height: 28 }} />
            <span className='collect-chip' style={{ width: 72, height: 28 }} />
          </div>
        </div>

        <div className='collect-frame'>
          <div className='collect-section-head'>
            <span className='collect-section-index' aria-hidden='true'>
              01
            </span>
            <div className='collect-section-copy' style={{ flex: 1 }}>
              <div className='collect-skel' style={{ height: 16, width: '55%' }} />
              <div className='collect-skel collect-skel-xs' />
            </div>
          </div>
          <div className='collect-questions'>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className='collect-q'>
                <div className='collect-q-head'>
                  <span className='collect-q-num'>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div style={{ flex: 1, paddingTop: 8 }}>
                    <div className='collect-skel collect-skel-sm' />
                  </div>
                </div>
                <div className='collect-q-body'>
                  <div className='collect-skel-input' />
                </div>
              </div>
            ))}
          </div>
          <div className='collect-nav'>
            <span className='collect-btn' style={{ opacity: 0.35, pointerEvents: 'none' }} />
            <span
              className='collect-btn collect-btn-ink'
              style={{ opacity: 0.35, pointerEvents: 'none' }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
