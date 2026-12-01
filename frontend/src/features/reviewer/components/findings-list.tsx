'use client';

import { useState, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import type {
  ReviewerFinding,
  FindingIssueType,
  FindingStatus
} from '../api/types';
import { useTranslations } from 'next-intl';
import { updateFindingStatus } from '../api/service';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  panelWashClass,
  planFieldLabelClass,
  primaryCtaClass,
  quietActionClass
} from '@/components/survai-panel';

const ISSUE_KEY: Record<FindingIssueType, string> = {
  leading_wording: 'issueLeading',
  double_barreled: 'issueDouble',
  ambiguous: 'issueAmbiguous',
  objective_misalignment: 'issueMisalignment',
  other: 'issueOther'
};

const FILTER_KEY = {
  all: 'filterAll',
  open: 'filterOpen',
  accepted: 'filterAccepted',
  dismissed: 'filterDismissed'
} as const;

const EMPTY_FILTER_KEY = {
  open: 'noOpenFindings',
  accepted: 'noAcceptedFindings',
  dismissed: 'noDismissedFindings'
} as const;

interface FindingsListProps {
  findings: ReviewerFinding[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFindingUpdate?: (finding: ReviewerFinding) => void;
  onApplyFix?: (finding: ReviewerFinding) => void | Promise<void>;
  onNavigateToQuestion?: (questionId: string) => void;
  readOnly?: boolean;
}

export function FindingsList({
  findings,
  open,
  onOpenChange,
  onFindingUpdate,
  onApplyFix,
  onNavigateToQuestion,
  readOnly = false
}: FindingsListProps) {
  const t = useTranslations('review');
  const [filter, setFilter] = useState<FindingStatus | 'all'>('open');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = {
    all: findings.length,
    open: findings.filter((f) => f.status === 'open').length,
    accepted: findings.filter((f) => f.status === 'accepted').length,
    dismissed: findings.filter((f) => f.status === 'dismissed').length
  };

  const filtered = findings.filter(
    (f) => filter === 'all' || f.status === filter
  );

  useEffect(() => {
    if (!open) return;
    if (counts.open > 0) {
      setFilter('open');
    } else {
      setFilter('all');
    }
  }, [open, counts.open]);

  useEffect(() => {
    if (!open) {
      setExpandedId(null);
      return;
    }
    const firstOpen = filtered.find((f) => f.status === 'open');
    setExpandedId(firstOpen?.id ?? filtered[0]?.id ?? null);
  }, [open, filter]); // eslint-disable-line react-hooks/exhaustive-deps -- seed expand once per open/filter

  function handleNavigate(questionId: string) {
    onOpenChange(false);
    // Let the sheet start closing before scrolling the page.
    window.setTimeout(() => {
      onNavigateToQuestion?.(questionId);
    }, 180);
  }

  return (
    <>
      <SurvaiPanel>
        <div className={cn(panelWashClass, 'px-4 py-3.5 sm:px-5')}>
          <div className='flex items-start justify-between gap-3'>
            <div className='min-w-0'>
              <h3 className='font-display text-lg font-bold tracking-tight text-foreground'>
                {t('findings')}
              </h3>
              <p className='mt-0.5 text-sm font-medium text-foreground/70'>
                {t('findingsCounts', {
                  open: counts.open,
                  accepted: counts.accepted,
                  dismissed: counts.dismissed
                })}
              </p>
            </div>
            <span className='inline-flex min-w-7 items-center justify-center border border-foreground/20 bg-primary px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-primary-foreground'>
              {counts.all}
            </span>
          </div>
        </div>
        <SurvaiPanelBody className='space-y-3'>
          <p className='text-sm leading-relaxed text-foreground'>
            {counts.open > 0
              ? t('openFindingsReminder')
              : t('noOpenFindingsReady')}
          </p>
          <Button
            type='button'
            onClick={() => onOpenChange(true)}
            className={cn(primaryCtaClass, 'w-full justify-between')}
          >
            {t('viewFindings')}
            <Icons.arrowRight className='size-4' />
          </Button>
        </SurvaiPanelBody>
      </SurvaiPanel>

      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side='right'
          className='w-full gap-0 overflow-hidden border-l border-border bg-background p-0 sm:!w-1/2 sm:!max-w-[50vw]'
        >
          <SheetHeader className={cn(panelWashClass, 'space-y-0 px-5 py-4 pr-14')}>
            <div className='flex flex-wrap items-start justify-between gap-3'>
              <div className='min-w-0 space-y-1'>
                <SheetTitle className='font-display text-xl font-bold tracking-[-0.035em] text-foreground'>
                  {t('findings')}
                </SheetTitle>
                <SheetDescription className='text-sm font-medium leading-snug text-foreground/70'>
                  {t('findingsCounts', {
                    open: counts.open,
                    accepted: counts.accepted,
                    dismissed: counts.dismissed
                  })}
                </SheetDescription>
              </div>
              <span className='inline-flex min-w-7 items-center justify-center border border-foreground/20 bg-primary px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-primary-foreground'>
                {counts.all}
              </span>
            </div>
          </SheetHeader>

          <div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
            <div className='shrink-0 border-b border-border px-5 py-3'>
              <div
                role='tablist'
                aria-label={t('filterFindings')}
                className='flex flex-wrap gap-1.5'
              >
                {(['all', 'open', 'accepted', 'dismissed'] as const).map(
                  (status) => {
                    const active = filter === status;
                    return (
                      <button
                        key={status}
                        type='button'
                        role='tab'
                        aria-selected={active}
                        onClick={() => setFilter(status)}
                        className={cn(
                          'inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-semibold capitalize transition-colors',
                          active
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-foreground/15 bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                        )}
                      >
                        {t(FILTER_KEY[status])}
                        {status !== 'all' ? (
                          <span className='font-mono text-[10px] tabular-nums opacity-80'>
                            {counts[status]}
                          </span>
                        ) : null}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4'>
              {filtered.length === 0 ? (
                <div className='flex flex-col items-center justify-center px-4 py-16 text-center'>
                  <p className='text-sm font-semibold text-foreground'>
                    {filter === 'all'
                      ? t('noFindingsDetected')
                      : t(EMPTY_FILTER_KEY[filter])}
                  </p>
                  <p className='text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed'>
                    {filter === 'all'
                      ? t('noFindingsHint')
                      : t('tryAnotherFilter')}
                  </p>
                </div>
              ) : (
                <ul className='space-y-2'>
                  {filtered.map((finding, index) => (
                    <li key={finding.id}>
                      <FindingDrawerItem
                        finding={finding}
                        index={index}
                        expanded={expandedId === finding.id}
                        onToggle={() =>
                          setExpandedId((curr) =>
                            curr === finding.id ? null : finding.id
                          )
                        }
                        onUpdate={onFindingUpdate}
                        onApplyFix={onApplyFix}
                        onNavigateToQuestion={handleNavigate}
                        readOnly={readOnly}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function FindingDrawerItem({
  finding,
  index,
  expanded,
  onToggle,
  onUpdate,
  onApplyFix,
  onNavigateToQuestion,
  readOnly = false
}: {
  finding: ReviewerFinding;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  onUpdate?: (finding: ReviewerFinding) => void;
  onApplyFix?: (finding: ReviewerFinding) => void | Promise<void>;
  onNavigateToQuestion?: (questionId: string) => void;
  readOnly?: boolean;
}) {
  const t = useTranslations('review');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const canJump = Boolean(finding.questionId && onNavigateToQuestion);
  const canApplyFix = Boolean(
    !readOnly &&
      onApplyFix &&
      finding.status === 'open' &&
      finding.questionId &&
      finding.suggestedRewrite?.trim()
  );

  const handleStatusChange = useCallback(
    async (status: FindingStatus) => {
      if (readOnly || !onUpdate) return;
      setIsUpdating(true);
      try {
        const updated = await updateFindingStatus(finding.id, status);
        if (updated) {
          onUpdate(updated);
          toast.success(
            status === 'accepted'
              ? t('findingAccepted')
              : status === 'dismissed'
                ? t('findingDismissed')
                : t('findingReopened')
          );
        }
      } catch {
        toast.error(t('findingUpdateFailed'));
      } finally {
        setIsUpdating(false);
      }
    },
    [finding.id, onUpdate, readOnly, t]
  );

  const handleApplyFix = useCallback(async () => {
    if (!canApplyFix || !onApplyFix) return;
    setIsApplying(true);
    try {
      await onApplyFix(finding);
    } finally {
      setIsApplying(false);
    }
  }, [canApplyFix, finding, onApplyFix]);

  return (
    <div
      className={cn(
        'border border-foreground/15 bg-card transition-[border-color,background-color]',
        expanded && 'border-foreground/30 bg-brand-soft/35',
        finding.status === 'dismissed' && !expanded && 'opacity-70'
      )}
    >
      <button
        type='button'
        onClick={onToggle}
        aria-expanded={expanded}
        className='flex w-full items-start gap-3 px-3.5 py-3.5 text-left'
      >
        <span className='mt-0.5 flex size-8 shrink-0 items-center justify-center border border-foreground/15 bg-primary font-mono text-xs font-bold tabular-nums text-primary-foreground'>
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className='min-w-0 flex-1 space-y-1.5'>
          <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
            <span className='text-sm font-semibold text-foreground'>
              {t(ISSUE_KEY[finding.issueType])}
            </span>
            {finding.sectionTitle ? (
              <span className='text-[11px] text-muted-foreground'>
                {finding.sectionTitle}
              </span>
            ) : null}
            {finding.status !== 'open' ? (
              <span
                className={cn(
                  'border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] uppercase',
                  finding.status === 'accepted'
                    ? 'border-foreground/15 bg-brand-soft text-foreground'
                    : 'border-border bg-muted text-muted-foreground'
                )}
              >
                {finding.status === 'accepted'
                  ? t('filterAccepted')
                  : t('filterDismissed')}
              </span>
            ) : null}
          </span>
          <span className='line-clamp-2 block text-xs leading-relaxed text-foreground/80'>
            {finding.explanation}
          </span>
        </span>
        <Icons.chevronsDown
          className={cn(
            'mt-1 size-4 shrink-0 text-muted-foreground transition-transform',
            expanded && 'rotate-180'
          )}
        />
      </button>

      {expanded ? (
        <div className='space-y-3 border-t border-foreground/10 px-3.5 py-3.5'>
          <p className='text-sm leading-relaxed text-foreground'>
            {finding.explanation}
          </p>

          {finding.questionText || canJump ? (
            <div className='flex flex-wrap items-center gap-2 border border-foreground/10 bg-background px-3 py-2.5'>
              {finding.questionText ? (
                <p className='min-w-0 flex-1 text-xs italic leading-relaxed text-muted-foreground'>
                  &ldquo;{finding.questionText}&rdquo;
                </p>
              ) : null}
              {canJump ? (
                <button
                  type='button'
                  onClick={() =>
                    onNavigateToQuestion?.(finding.questionId!)
                  }
                  className='inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-foreground hover:underline'
                >
                  {t('viewQuestion')}
                  <Icons.arrowRight className='size-3' />
                </button>
              ) : null}
            </div>
          ) : null}

          {finding.suggestedRewrite ? (
            <div className='space-y-2'>
              <p className={planFieldLabelClass}>{t('suggestedRewrite')}</p>
              <div className='border border-[color-mix(in_srgb,var(--brand)_40%,var(--border))] bg-brand-soft/60 px-3 py-2.5'>
                <p className='text-sm leading-relaxed text-foreground'>
                  {finding.suggestedRewrite}
                </p>
              </div>
            </div>
          ) : null}

          {!readOnly && finding.status === 'open' ? (
            <div className='flex flex-wrap items-center gap-2 pt-1'>
              {canApplyFix ? (
                <Button
                  type='button'
                  disabled={isApplying || isUpdating}
                  onClick={() => void handleApplyFix()}
                  className={cn(primaryCtaClass, 'h-9')}
                >
                  {isApplying ? (
                    <Icons.spinner className='size-3.5 animate-spin' />
                  ) : (
                    <Icons.check className='size-3.5' />
                  )}
                  {t('applyFix')}
                </Button>
              ) : null}
              <Button
                type='button'
                variant='outline'
                disabled={isUpdating || isApplying}
                onClick={() => void handleStatusChange('accepted')}
                className={cn(quietActionClass, 'h-9')}
              >
                <Icons.check className='size-3.5' />
                {t('accept')}
              </Button>
              <Button
                type='button'
                variant='ghost'
                disabled={isUpdating || isApplying}
                onClick={() => void handleStatusChange('dismissed')}
                className='h-9 rounded-none px-3 text-sm text-muted-foreground'
              >
                {t('dismiss')}
              </Button>
            </div>
          ) : null}

          {!readOnly && finding.status !== 'open' ? (
            <Button
              type='button'
              variant='outline'
              disabled={isUpdating}
              onClick={() => void handleStatusChange('open')}
              className={cn(quietActionClass, 'h-9')}
            >
              {t('reopen')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
